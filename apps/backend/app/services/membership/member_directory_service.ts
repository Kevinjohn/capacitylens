import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { DatabaseQueryBuilderContract } from '@adonisjs/lucid/types/querybuilder'
import {
  ROLES,
  isRole,
  isMembershipStatus,
  type MembershipStatus,
  type Role,
} from '@capacitylens/shared/account/types'
import { canMasqueradeAs, canReceiveOwnership } from '@capacitylens/shared/domain/access'
import { foldText } from '@capacitylens/shared/lib/strings'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import access from '#config/access_control'
import { FOLD_TEXT_SQL_FUNCTION } from '#config/database'
import { AuthorizationService } from '#services/auth/authorization_service'
import type { ActorTransactionContext } from '#services/auth/current_actor_service'
import { MemberSignInTrackingService } from '#services/membership/member_sign_in_tracking_service'
import {
  type MemberResourceFields,
  type MemberResourceLinkProjection,
  MemberResourceDirectoryService,
} from '#services/member_resources/member_resource_directory_service'

/** Rows per page in each section of the member directory. */
export const MEMBER_PAGE_SIZE = 25

interface MembershipDirectoryRow {
  user_id: string
  role: string
  status: string
  created_at: string
  display_name: string | null
  email: string | null
}

/** A member as returned by the company directory. */
export interface MemberDirectoryEntry {
  userId: string
  role: Role
  status: MembershipStatus
  /** Whether the reader may change this member's role or status, as the package decides. */
  manage: boolean
  /** Whether the reader may view as this member in this company. */
  mayMasquerade: boolean
  createdAt: string
  name: string | null
  email: string | null
  signInConfirmed: boolean | null
  isSelf: boolean
  /** Whether ownership may pass to this member: an active Admin whose admission stands. */
  ownershipCandidate: boolean
  /**
   * Whether the member's admission approval is not granted (waiting, declined or withdrawn), so
   * every admitted route refuses them until an Owner or Admin approves them. Independent of
   * `status`.
   */
  needsApproval: boolean
  resourceLink: MemberResourceLinkProjection | null
}

interface MemberResourceCandidate {
  resourceId: string
  label: string
}

/** Which members to list: one status, a page and the name or email text to match. */
export interface MemberListQuery {
  status: MembershipStatus
  search?: string
  page?: number
}

/** Where the list is served, so its metadata links to its own pages. */
export interface MemberListLinks {
  /** The list route's path, without its query string. */
  baseUrl: string
}

/** One page of members with one status, and the framework's paginator metadata. */
export interface MemberList {
  entries: MemberDirectoryEntry[]
  /** The paginator's `getMeta()`, sent as the list's metadata. */
  meta: Record<string, unknown>
}

/** The member directory read for one company and actor. */
export interface MemberDirectoryReadInput {
  companyId: string
  actor: { actorId: string; role: Role }
}

/** The company-wide part of the member directory, which no page or search changes. */
export interface MemberDirectory {
  /** The reader's own role, which a member page may not include. */
  viewerRole: Role
  /** Every resource linked to a member, so a page can offer only unlinked people. */
  linkedResourceIds: string[]
  /** Every member ownership may pass to, regardless of page or search. */
  ownershipCandidates: MemberDirectoryEntry[]
  signInTrackingEnabled: boolean
  resourceCandidates: MemberResourceCandidate[]
}

type SignInTracking = Awaited<ReturnType<MemberSignInTrackingService['readTracking']>>

const ROLE_ORDER_SQL = `CASE member.role ${ROLES.map(() => 'WHEN ? THEN ?').join(' ')} ELSE ? END`
const ROLE_ORDER_BINDINGS = [...ROLES.flatMap((role, index) => [role, index]), ROLES.length]

// A backslash escapes LIKE wildcards so a search for `50%` matches the text, not a pattern. The
// search is folded the way the compared columns are, so accents and case do not decide a match.
function buildContainsPattern(search: string): string {
  return `%${foldText(search).replaceAll(/[\\%_]/g, (character) => `\\${character}`)}%`
}

/** The company member directory an Owner or Admin manages. */
@inject()
export class MemberDirectoryService {
  #authorization: AuthorizationService
  #memberResources: MemberResourceDirectoryService
  #signInTracking: MemberSignInTrackingService

  constructor(
    authorization: AuthorizationService,
    memberResources: MemberResourceDirectoryService,
    signInTracking: MemberSignInTrackingService
  ) {
    this.#authorization = authorization
    this.#memberResources = memberResources
    this.#signInTracking = signInTracking
  }

  /** One page of members, for a caller who holds member management in the company now. */
  async listManaged(
    context: Pick<ActorTransactionContext, 'actor' | 'trx'>,
    companyId: string,
    query: MemberListQuery,
    links?: MemberListLinks
  ): Promise<MemberList> {
    const actor = await this.#authorization.assertCompanyPermission(
      companyId,
      'members:manage',
      context
    )
    return this.list(context.trx, { companyId, actor }, query, links)
  }

  /**
   * Lists one page of the members with `query.status`, after the caller authorizes company member
   * management. Members order by role, then name, then user id; a page past the end returns the
   * last page instead. With `links`, the metadata's page URLs carry the route and its status and
   * search.
   *
   * @throws `Error` when a stored role or status is not one the product knows.
   */
  async list(
    trx: TransactionClientContract,
    { companyId, actor }: MemberDirectoryReadInput,
    query: MemberListQuery,
    links?: MemberListLinks
  ): Promise<MemberList> {
    const search = query.search?.trim() ?? ''
    const rows = this.#selectMembers(trx, companyId)
      .where('member.status', query.status)
      .if(search !== '', (builder) => {
        const pattern = buildContainsPattern(search)
        return builder.where((match) =>
          match
            .whereRaw(`${FOLD_TEXT_SQL_FUNCTION}(member_user.display_name) like ? escape '\\'`, [
              pattern,
            ])
            .orWhereRaw(`${FOLD_TEXT_SQL_FUNCTION}(member_user.email) like ? escape '\\'`, [
              pattern,
            ])
        )
      })
    let paginator = await rows.clone().paginate(query.page ?? 1, MEMBER_PAGE_SIZE)
    if (paginator.currentPage > paginator.lastPage) {
      paginator = await rows.clone().paginate(paginator.lastPage, MEMBER_PAGE_SIZE)
    }
    if (links) {
      paginator
        .baseUrl(links.baseUrl)
        .queryString({ status: query.status, ...(search === '' ? {} : { search }) })
    }
    const tracking = await this.#signInTracking.readTracking(companyId, trx)
    return {
      entries: await this.#buildEntries(trx, { companyId, actor, tracking }, paginator.all()),
      meta: paginator.getMeta(),
    }
  }

  /**
   * Builds the company-wide part of the member directory after the caller authorizes company
   * member management.
   *
   * @throws `Error` when a stored role or status is not one the product knows.
   */
  async read(
    trx: TransactionClientContract,
    { companyId, actor }: MemberDirectoryReadInput
  ): Promise<MemberDirectory> {
    const [candidateRows, tracking, resourceCandidates, linkedResourceIds] = await Promise.all([
      this.#selectMembers(trx, companyId)
        .where('member.role', 'admin')
        .where('member.status', 'active'),
      this.#signInTracking.readTracking(companyId, trx),
      this.#memberResources.readCandidates(trx, companyId),
      this.#memberResources.listLinkedResourceIds(trx, companyId),
    ])
    const candidates = await this.#buildEntries(trx, { companyId, actor, tracking }, candidateRows)
    return {
      viewerRole: actor.role,
      linkedResourceIds,
      ownershipCandidates: candidates.filter((entry) => entry.ownershipCandidate),
      signInTrackingEnabled: tracking.enabled,
      resourceCandidates,
    }
  }

  async #buildEntries(
    trx: TransactionClientContract,
    context: MemberDirectoryReadInput & { tracking: SignInTracking },
    rows: MembershipDirectoryRow[]
  ): Promise<MemberDirectoryEntry[]> {
    const { companyId, actor, tracking } = context
    const resourceFields = await this.#memberResources.readMemberFields(
      trx,
      companyId,
      rows.map((row) => row.user_id)
    )
    const entries: MemberDirectoryEntry[] = []
    for (const row of rows) {
      // The lookup producer seeds every requested member ID before applying any links.
      const fields = resourceFields.get(row.user_id) as MemberResourceFields
      entries.push(await this.#buildEntry(trx, { row, actor, fields, tracking }))
    }
    return entries
  }

  #selectMembers(
    trx: TransactionClientContract,
    companyId: string
  ): DatabaseQueryBuilderContract<MembershipDirectoryRow> {
    return trx
      .from(`${access.config.membershipsTable} as member`)
      .leftJoin('users as member_user', 'member_user.id', 'member.user_id')
      .where('member.scope_id', companyId)
      .select(
        'member.user_id',
        'member.role',
        'member.status',
        'member.created_at',
        'member_user.display_name',
        'member_user.email'
      )
      .orderByRaw(ROLE_ORDER_SQL, ROLE_ORDER_BINDINGS)
      .orderByRaw(`${FOLD_TEXT_SQL_FUNCTION}(trim(coalesce(member_user.display_name, ''))) asc`)
      .orderBy('member.user_id', 'asc')
  }

  async #buildEntry(
    trx: TransactionClientContract,
    input: {
      row: MembershipDirectoryRow
      actor: { actorId: string; role: Role }
      fields: MemberResourceFields
      tracking: SignInTracking
    }
  ): Promise<MemberDirectoryEntry> {
    const { row, actor, fields, tracking } = input
    const userId = row.user_id
    if (!isRole(row.role)) throw new Error('Membership has an invalid role.')
    if (!isMembershipStatus(row.status)) throw new Error('Membership has an invalid status.')
    const admissionRecord = await admission.record(userId, trx)
    return {
      userId,
      role: row.role,
      status: row.status,
      manage: access.decideManagement({
        actorRole: actor.role,
        targetRole: row.role,
        isSelf: actor.actorId === userId,
      }).allowed,
      mayMasquerade:
        row.status === 'active' &&
        actor.actorId !== userId &&
        canMasqueradeAs(actor.role, row.role),
      createdAt: row.created_at,
      name: row.display_name ?? null,
      email: row.email ?? null,
      signInConfirmed: tracking.enabled ? tracking.confirmations.has(userId) : null,
      isSelf: actor.actorId === userId,
      ownershipCandidate:
        canReceiveOwnership(row.role, row.status) && (await admission.isAdmitted(userId, trx)),
      needsApproval: admissionRecord?.approval?.status !== 'approved',
      ...fields,
    }
  }
}
