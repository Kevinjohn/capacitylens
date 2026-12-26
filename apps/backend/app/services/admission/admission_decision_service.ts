import { inject } from '@adonisjs/core'
import type { Logger } from '@adonisjs/core/logger'
import db from '@adonisjs/lucid/services/db'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { E_ACCOUNT_KIT_UNVERIFIED_EMAIL } from '@kevinjohn/adonisjs-account-kit/errors'
import { TransactionManager } from '@kevinjohn/adonisjs-account-kit/transaction'
import type { CurrentAccountInput } from '@kevinjohn/adonisjs-account-kit/types'
import {
  errors as admissionErrors,
  type AdmissionActorInput,
  type AdmissionApprovalStatus,
} from '@kevinjohn/adonisjs-account-admission'
import type { AdmissionPage } from '@kevinjohn/adonisjs-account-admission/types'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import { isRole } from '@capacitylens/shared/account/types'
import access from '#config/access_control'
import IdentityAuthorizationException from '#exceptions/identity_authorization_exception'
import NotFoundException from '#exceptions/not_found_exception'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'
import { AuthorizationService } from '#services/auth/authorization_service'
import { InstallationCompanyService } from '#services/installation_company_service'
import { AdmissionMembershipService } from '#services/membership/admission_membership_service'

/**
 * Answers the requests Account Admission refuses with the product's own exceptions, 404 for an
 * account that does not exist and 422 for an unknown actor or an unreadable listing query, and the
 * sentence the screens have always shown for them. Any other error stays as it is.
 */
function asProductRefusal(error: unknown) {
  if (error instanceof admissionErrors.E_ADMISSION_USER_NOT_FOUND) {
    return new NotFoundException('Account request rejected.')
  }
  if (
    error instanceof admissionErrors.E_ADMISSION_UNKNOWN_ACTOR ||
    error instanceof admissionErrors.E_ADMISSION_INVALID_LIST_QUERY
  ) {
    return new ValidationRefusalException('Account request rejected.')
  }
  return error
}

/** Rows on one page of an admission request list, as on every management list. */
export const ADMISSION_PAGE_SIZE = 25

/** Owner and Admin admission decisions and the queue they decide, applied through Account Admission. */
@inject()
export class AdmissionDecisionService {
  #admissionMemberships: AdmissionMembershipService
  #authorization: AuthorizationService
  #installationCompany: InstallationCompanyService

  constructor(
    admissionMemberships: AdmissionMembershipService,
    authorization: AuthorizationService,
    installationCompany: InstallationCompanyService
  ) {
    this.#admissionMemberships = admissionMemberships
    this.#authorization = authorization
    this.#installationCompany = installationCompany
  }

  /**
   * Applies an Owner or Admin admission decision, approve or decline, to a person asking to join.
   * When a company is named, the caller must manage invitations there and the subject cannot
   * belong exclusively to other companies. An approval also grants the company membership, after
   * the decision has committed; if that grant fails the approval still stands and, while the
   * installation has one company, the person's next session read grants it
   * (`AdmissionMembershipService.grantMembershipMissedOnApproval`).
   */
  async decide(input: {
    actorId: string | number
    /** The caller's sign-in, rechecked live inside the decision. */
    current: CurrentAccountInput
    userId: string
    decision: 'approve' | 'reject'
    /** Company context for multi-company isolation and membership grant on approval. */
    companyId?: string
    /** The request's logger, so a failed grant is reported with its request id. */
    logger: Logger
  }) {
    const actorId = String(input.actorId)
    const grantCompanyId = await this.#authorizeAndResolveDecisionCompany(
      actorId,
      input.userId,
      input.decision,
      input.companyId
    )
    try {
      const record = await admission[input.decision]({
        ...this.#liveCredential(input.actorId, input.current),
        userId: input.userId,
      })
      if (input.decision === 'approve') {
        await this.#grantMembership({ ...input, companyId: grantCompanyId })
      }
      return { userId: String(record.userId), approval: record.approval }
    } catch (error) {
      throw asProductRefusal(error)
    }
  }

  async #authorizeAndResolveDecisionCompany(
    actorId: string,
    subjectId: string,
    decision: 'approve' | 'reject',
    requestedCompanyId?: string
  ): Promise<string | undefined> {
    if (requestedCompanyId) {
      const actorRole = await this.#authorization.getActiveCompanyRole(
        actorId,
        requestedCompanyId,
        undefined
      )
      if (!actorRole || !access.can(actorRole, 'invitations:manage')) {
        throw new IdentityAuthorizationException()
      }
      const subjectMemberships = await access.memberships.listForUser(subjectId, undefined)
      if (subjectMemberships.length > 0) {
        const inCompany = subjectMemberships.find(
          (membership) => String(membership.scopeId) === requestedCompanyId
        )
        if (!inCompany) throw new IdentityAuthorizationException()
        if (
          isRole(inCompany.role) &&
          !access.decideManagement({
            actorRole,
            targetRole: inCompany.role,
            isSelf: actorId === subjectId,
          }).allowed
        ) {
          throw new IdentityAuthorizationException()
        }
      }
      return requestedCompanyId
    }
    if (decision !== 'approve') return undefined
    if (!(await this.#installationCompany.hasMultipleCompanies())) return undefined
    const subjectMemberships = await access.memberships.listForUser(subjectId, undefined)
    if (subjectMemberships.length > 0) return undefined
    const manageable = await this.#authorization.listManageableCompanyIds(
      actorId,
      'invitations:manage',
      undefined
    )
    if (manageable.length === 1) return manageable[0]
    if (manageable.length > 1) {
      throw new ValidationRefusalException('Select a company to approve this request.')
    }
    return undefined
  }

  async #grantMembership({
    userId,
    actorId,
    companyId,
    logger,
  }: {
    userId: string
    actorId: string | number
    companyId?: string
    logger: Logger
  }) {
    try {
      await new TransactionManager(db).run((trx) =>
        this.#admissionMemberships.grantMembershipOnApproval(
          userId,
          String(actorId),
          trx,
          companyId
        )
      )
    } catch (error) {
      // The approval has committed; with one company the person's next session read retries the grant.
      logger.warn(
        { code: 'ADMISSION_MEMBERSHIP_GRANT_FAILED', err: error },
        'Membership grant after approval failed'
      )
    }
  }

  /**
   * The live credential Account Admission rechecks inside its own transaction, under the account
   * lock. It writes only through that transaction, so a retried transaction repeats it safely; an
   * expired or revoked sign-in throws `E_ACCOUNT_KIT_INVALID_SESSION`, which reaches the caller's
   * sign-in recovery.
   */
  #liveCredential(actorId: string | number, current: CurrentAccountInput): AdmissionActorInput {
    return {
      actorId,
      credential: 'live',
      current: async ({ trx }) => {
        const account = await accountKit.authentication.currentInTransaction(current, trx)
        if (!account.active) throw new E_ACCOUNT_KIT_UNVERIFIED_EMAIL()
        return account.id
      },
    }
  }

  /**
   * Filters a page of admission items to those visible in `allowedCompanyIds`: unassigned open
   * sign-ups and subjects who hold a membership in at least one allowed company. Subjects who
   * belong exclusively to other companies are excluded, and a subject who also belongs to another
   * company is listed without invitation details, which may be that company's.
   */
  async #filterItemsForCompanies(
    items: AdmissionPage['items'],
    allowedCompanyIds: ReadonlySet<string>
  ): Promise<AdmissionPage['items']> {
    if (items.length === 0) return items
    const userIds = items.map((item) => String(item.userId))
    const rows = await db
      .from(access.config.membershipsTable)
      .whereIn('user_id', userIds)
      .select('user_id', 'scope_id')
    const scopesByUser = new Map<string, Set<string>>()
    for (const row of rows) {
      const uid = String(row.user_id)
      const scopes = scopesByUser.get(uid) ?? new Set<string>()
      scopes.add(String(row.scope_id))
      scopesByUser.set(uid, scopes)
    }
    return items.flatMap((item) => {
      const scopes = [...(scopesByUser.get(String(item.userId)) ?? [])]
      if (scopes.every((scopeId) => allowedCompanyIds.has(scopeId))) return [item]
      if (scopes.some((scopeId) => allowedCompanyIds.has(scopeId))) {
        return [{ ...item, invitation: null }]
      }
      return []
    })
  }

  /**
   * One page of the admission requests the actor may decide, oldest first, with the cursor for the
   * next page or null. When `companyId` is provided, requires `invitations:manage` there and hides
   * subjects belonging exclusively to other companies. A search keeps requests whose email
   * contains it, ignoring case.
   */
  async listRequests(input: {
    actorId: string | number
    /** The caller's sign-in, rechecked live inside each package page read. */
    current: CurrentAccountInput
    companyId?: string
    status?: AdmissionApprovalStatus
    cursor?: string
    search?: string
  }): Promise<AdmissionPage> {
    const { actorId, current, companyId, status } = input
    const actorIdString = String(actorId)
    let allowedCompanyIds: Set<string> | null = null
    if (companyId) {
      const actorRole = await this.#authorization.getActiveCompanyRole(
        actorIdString,
        companyId,
        undefined
      )
      if (!actorRole || !access.can(actorRole, 'invitations:manage')) {
        throw new IdentityAuthorizationException()
      }
      allowedCompanyIds = new Set([companyId])
    } else if (await this.#installationCompany.hasMultipleCompanies()) {
      allowedCompanyIds = new Set(
        await this.#authorization.listManageableCompanyIds(
          actorIdString,
          'invitations:manage',
          undefined
        )
      )
    }

    const search = input.search?.toLowerCase()
    const readPage = async (cursor: string | undefined, limit = ADMISSION_PAGE_SIZE) => {
      const page = await admission.list({
        status,
        cursor,
        limit,
        ...this.#liveCredential(actorId, current),
      })
      if (allowedCompanyIds === null) return page
      return { ...page, items: await this.#filterItemsForCompanies(page.items, allowedCompanyIds) }
    }
    const hasVisibleItemAfter = async (cursor: string) => {
      let next: string | null = cursor
      while (next) {
        const page: AdmissionPage = await readPage(next)
        if (page.items.length > 0) return true
        next = page.nextCursor
      }
      return false
    }
    const items: AdmissionPage['items'] = []
    let cursor = input.cursor
    try {
      if (!search && allowedCompanyIds === null) return await readPage(cursor)
      do {
        // The cursor marks the end of the package page, so rows cut from it would never be listed.
        // A list asks only for the rows it has room for; a search keeps every match it reads.
        const page = await readPage(cursor, search ? undefined : ADMISSION_PAGE_SIZE - items.length)
        const matched = search
          ? page.items.filter((item) => item.email.toLowerCase().includes(search))
          : page.items
        items.push(...matched)
        cursor = page.nextCursor ?? undefined
      } while (cursor && items.length < ADMISSION_PAGE_SIZE)
      // Only other companies' people may remain, and Next must not open an empty page.
      if (!search && cursor && !(await hasVisibleItemAfter(cursor))) cursor = undefined
    } catch (error) {
      throw asProductRefusal(error)
    }
    return { items, nextCursor: cursor ?? null }
  }
}
