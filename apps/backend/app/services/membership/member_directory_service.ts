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
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import access from '#config/access_control'
import { AuthorizationService } from '#services/auth/authorization_service'
import type { ActorTransactionContext } from '#services/auth/current_actor_service'
import { FOLD_TEXT_SQL_FUNCTION, foldText } from '#services/fold_text'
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

/** One section's position in the paged member directory. */
export interface MemberPage {
  /** The page returned, clamped to the last page that has rows. */
  currentPage: number
  perPage: number
  /** Members in this section that match the search. */
  total: number
}

/** Which page of each section to read, and the name or email text to match. */
export interface MemberDirectoryQuery {
  search?: string
  activePage?: number
  inactivePage?: number
}

/** The member directory read for one company, actor and query. */
export interface MemberDirectoryReadInput {
  companyId: string
  actor: { actorId: string; role: Role }
  query?: MemberDirectoryQuery
}

/** The company-scoped membership directory response. */
export interface MemberDirectory {
  /** The requested page of active members, then the requested page of inactive members. */
  members: MemberDirectoryEntry[]
  memberPages: { active: MemberPage; inactive: MemberPage }
  /** The reader's own role, which the current page may not include. */
  viewerRole: Role
  /** Every resource linked to a member, so a page can offer only unlinked people. */
  linkedResourceIds: string[]
  /** Every member ownership may pass to, regardless of page or search. */
  ownershipCandidates: MemberDirectoryEntry[]
  signInTrackingEnabled: boolean
  resourceCandidates: MemberResourceCandidate[]
}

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

  /** The member directory, for a caller who holds member management in the company now. */
  async readManaged(
    context: Pick<ActorTransactionContext, 'actor' | 'trx'>,
    companyId: string,
    query: MemberDirectoryQuery = {}
  ): Promise<MemberDirectory> {
    const actor = await this.#authorization.assertCompanyPermission(
      companyId,
      'members:manage',
      context
    )
    return this.read(context.trx, { companyId, actor, query })
  }

  /**
   * Builds one page of each member section after the caller authorizes company member
   * management. Sections order by role, then name, then user id; a page past the end returns the
   * section's last page instead.
   *
   * @throws `Error` when a stored role or status is not one the product knows.
   */
  async read(
    trx: TransactionClientContract,
    { companyId, actor, query = {} }: MemberDirectoryReadInput
  ): Promise<MemberDirectory> {
    const search = query.search?.trim() ?? ''
    const [active, inactive, candidateRows, tracking, resourceCandidates, linkedResourceIds] =
      await Promise.all([
        this.#readSection(trx, companyId, {
          search,
          status: 'active',
          page: query.activePage ?? 1,
        }),
        this.#readSection(trx, companyId, {
          search,
          status: 'inactive',
          page: query.inactivePage ?? 1,
        }),
        this.#selectMembers(trx, companyId)
          .where('member.role', 'admin')
          .where('member.status', 'active'),
        this.#signInTracking.readTracking(companyId, trx),
        this.#memberResources.readCandidates(trx, companyId),
        this.#memberResources.listLinkedResourceIds(trx, companyId),
      ])
    const buildEntries = async (rows: MembershipDirectoryRow[]) => {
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
    const members = await buildEntries([...active.rows, ...inactive.rows])
    const candidateEntries = await buildEntries(candidateRows)
    const ownershipCandidates = candidateEntries.filter((entry) => entry.ownershipCandidate)
    return {
      members,
      memberPages: { active: active.page, inactive: inactive.page },
      viewerRole: actor.role,
      linkedResourceIds,
      ownershipCandidates,
      signInTrackingEnabled: tracking.enabled,
      resourceCandidates,
    }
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

  async #readSection(
    trx: TransactionClientContract,
    companyId: string,
    section: { search: string; status: 'active' | 'inactive'; page: number }
  ): Promise<{ rows: MembershipDirectoryRow[]; page: MemberPage }> {
    const pattern = buildContainsPattern(section.search)
    const rows = this.#selectMembers(trx, companyId)
      .if(
        section.status === 'active',
        (query) => query.where('member.status', 'active'),
        (query) => query.whereNot('member.status', 'active')
      )
      .if(section.search !== '', (query) =>
        query.where((match) =>
          match
            .whereRaw(`${FOLD_TEXT_SQL_FUNCTION}(member_user.display_name) like ? escape '\\'`, [
              pattern,
            ])
            .orWhereRaw(`${FOLD_TEXT_SQL_FUNCTION}(member_user.email) like ? escape '\\'`, [
              pattern,
            ])
        )
      )
    let paginator = await rows.clone().paginate(section.page, MEMBER_PAGE_SIZE)
    if (paginator.currentPage > paginator.lastPage) {
      paginator = await rows.clone().paginate(paginator.lastPage, MEMBER_PAGE_SIZE)
    }
    return {
      rows: paginator.all(),
      page: {
        currentPage: paginator.currentPage,
        perPage: paginator.perPage,
        total: paginator.total,
      },
    }
  }

  async #buildEntry(
    trx: TransactionClientContract,
    input: {
      row: MembershipDirectoryRow
      actor: { actorId: string; role: Role }
      fields: MemberResourceFields
      tracking: Awaited<ReturnType<MemberSignInTrackingService['readTracking']>>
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
