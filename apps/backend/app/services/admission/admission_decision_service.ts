import { inject } from '@adonisjs/core'
import type { Logger } from '@adonisjs/core/logger'
import db from '@adonisjs/lucid/services/db'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { E_ACCOUNT_KIT_UNVERIFIED_EMAIL } from '@kevinjohn/adonisjs-account-kit/errors'
import { TransactionManager } from '@kevinjohn/adonisjs-account-kit/transaction'
import type { CurrentAccountInput, Trx } from '@kevinjohn/adonisjs-account-kit/types'
import {
  errors as admissionErrors,
  type AdmissionActorInput,
  type AdmissionApprovalStatus,
} from '@kevinjohn/adonisjs-account-admission'
import type { AdmissionPage } from '@kevinjohn/adonisjs-account-admission/types'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import access from '#config/access_control'
import NotFoundException from '#exceptions/not_found_exception'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'
import { AdmissionRuleService } from '#services/account_kit/admission_rule_service'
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

/** Package pages one request reads before it answers with what it has and a cursor to continue. */
export const ADMISSION_PAGE_READS = 10

/** Owner and Admin admission decisions and the queue they decide, applied through Account Admission. */
@inject()
export class AdmissionDecisionService {
  #admissionMemberships: AdmissionMembershipService
  #admissionRules: AdmissionRuleService
  #authorization: AuthorizationService
  #installationCompany: InstallationCompanyService

  constructor(
    admissionMemberships: AdmissionMembershipService,
    admissionRules: AdmissionRuleService,
    authorization: AuthorizationService,
    installationCompany: InstallationCompanyService
  ) {
    this.#admissionMemberships = admissionMemberships
    this.#admissionRules = admissionRules
    this.#authorization = authorization
    this.#installationCompany = installationCompany
  }

  /**
   * Applies an Owner or Admin admission decision, approve or decline, to a person asking to join.
   * When a company is named, Account Admission checks inside the decision that the caller manages
   * invitations there and the subject does not belong only to other companies. An approval also
   * grants the company membership, after the decision has committed; if that grant fails the
   * approval still stands and the person's next session read grants it for the company recorded
   * with the approval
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
    const companyId =
      input.companyId ??
      (input.decision === 'approve'
        ? await this.#resolveApprovalCompany(actorId, input.userId)
        : undefined)
    try {
      const record = await admission[input.decision]({
        ...this.#liveCredential(input.actorId, input.current, async (trx) => {
          if (input.decision !== 'approve') return
          // Commits with the approval, so a grant that fails below is retried for this company.
          // An unknown company is left for the authorization check that follows to refuse.
          const company = companyId
            ? await trx.from('companies').where('id', companyId).select('id').first()
            : null
          await trx
            .from('users')
            .where('id', input.userId)
            .update({ approved_company_id: company?.id ?? null })
        }),
        userId: input.userId,
        scope: companyId,
      })
      if (input.decision === 'approve') {
        await this.#grantMembership({ ...input, companyId })
      }
      return { userId: String(record.userId), approval: record.approval }
    } catch (error) {
      throw asProductRefusal(error)
    }
  }

  /** The company an approval that names none joins, when several exist and the actor manages one. */
  async #resolveApprovalCompany(actorId: string, subjectId: string): Promise<string | undefined> {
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
      // The approval has committed; the person's next session read retries the grant.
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
   * sign-in recovery. `alongside` writes in that same transaction and rolls back with a refusal.
   */
  #liveCredential(
    actorId: string | number,
    current: CurrentAccountInput,
    alongside?: (trx: Trx) => Promise<void>
  ): AdmissionActorInput {
    return {
      actorId,
      credential: 'live',
      current: async ({ trx }) => {
        const account = await accountKit.authentication.currentInTransaction(current, trx)
        if (!account.active) throw new E_ACCOUNT_KIT_UNVERIFIED_EMAIL()
        await alongside?.(trx)
        return account.id
      },
    }
  }

  /**
   * Hides invitation details of people who also belong to a company outside `companyIds`, because
   * the invitation may be that company's.
   */
  async #hideForeignInvitations(items: AdmissionPage['items'], companyIds: string[]) {
    const companies = await this.#admissionRules.listCompanyIdsByUser(
      items.map((item) => String(item.userId)),
      db
    )
    return items.map((item) => {
      const joined = companies.get(String(item.userId)) ?? []
      return joined.every(({ companyId }) => companyIds.includes(companyId))
        ? item
        : { ...item, invitation: null }
    })
  }

  /**
   * One page of the admission requests the actor may decide, oldest first, with the cursor for the
   * next page or null. When `companyId` is provided, requires `invitations:manage` there and hides
   * subjects belonging exclusively to other companies. A search keeps requests whose email
   * contains it, ignoring case. A page can be short or empty while a cursor follows.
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
    const search = input.search?.toLowerCase()
    const items: AdmissionPage['items'] = []
    let cursor = input.cursor
    try {
      for (let read = 0; read < ADMISSION_PAGE_READS; read++) {
        // The cursor marks the end of the package page, so rows cut from it would never be listed:
        // ask only for the rows there is room for.
        const page = await admission.list({
          status,
          cursor,
          limit: ADMISSION_PAGE_SIZE - items.length,
          scope: companyId,
          ...this.#liveCredential(actorId, current),
        })
        items.push(
          ...page.items.filter((item) => !search || item.email.toLowerCase().includes(search))
        )
        cursor = page.nextCursor ?? undefined
        if (!cursor || items.length === ADMISSION_PAGE_SIZE) break
      }
    } catch (error) {
      throw asProductRefusal(error)
    }
    const nextCursor = cursor ?? null
    if (!(await this.#installationCompany.hasMultipleCompanies())) return { items, nextCursor }
    const companyIds = companyId
      ? [companyId]
      : await this.#authorization.listManageableCompanyIds(
          String(actorId),
          'invitations:manage',
          undefined
        )
    return { items: await this.#hideForeignInvitations(items, companyIds), nextCursor }
  }
}
