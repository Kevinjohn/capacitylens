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
import NotFoundException from '#exceptions/not_found_exception'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'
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

  constructor(admissionMemberships: AdmissionMembershipService) {
    this.#admissionMemberships = admissionMemberships
  }

  /**
   * Applies an Owner or Admin admission decision, approve or decline, to a person asking to join. Account Admission checks the
   * caller's authority before it looks the account up, so a caller without it is refused with 403
   * whether or not the account exists. An approval also grants the company membership, after the
   * decision has committed; if that grant fails the approval still stands and the person's next
   * session read grants it (`AdmissionMembershipService.grantMembershipMissedOnApproval`).
   */
  async decide(input: {
    actorId: string | number
    /** The caller's sign-in, rechecked live inside the decision. */
    current: CurrentAccountInput
    userId: string
    decision: 'approve' | 'reject'
    /** The request's logger, so a failed grant is reported with its request id. */
    logger: Logger
  }) {
    try {
      const record = await admission[input.decision]({
        ...this.#liveCredential(input.actorId, input.current),
        userId: input.userId,
      })
      if (input.decision === 'approve') await this.#grantMembership(input)
      return { userId: String(record.userId), approval: record.approval }
    } catch (error) {
      throw asProductRefusal(error)
    }
  }

  async #grantMembership({
    userId,
    actorId,
    logger,
  }: {
    userId: string
    actorId: string | number
    logger: Logger
  }) {
    try {
      await new TransactionManager(db).run((trx) =>
        this.#admissionMemberships.grantMembershipOnApproval(userId, String(actorId), trx)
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
   * One page of the admission requests the actor may decide, oldest first, with the cursor for the
   * next page or null. A search keeps the requests whose email contains it, ignoring case, and reads
   * Account Admission's pages until they hold a page of matches or the listing ends, because Account
   * Admission cannot search. A searched page can therefore hold fewer requests than a page, or up to
   * one package page more.
   */
  async listRequests(input: {
    actorId: string | number
    /** The caller's sign-in, rechecked live inside each package page read. */
    current: CurrentAccountInput
    status?: AdmissionApprovalStatus
    cursor?: string
    search?: string
  }): Promise<AdmissionPage> {
    const { actorId, current, status } = input
    const search = input.search?.toLowerCase()
    const readPage = (cursor: string | undefined) =>
      admission.list({
        status,
        cursor,
        limit: ADMISSION_PAGE_SIZE,
        ...this.#liveCredential(actorId, current),
      })
    const items: AdmissionPage['items'] = []
    let cursor = input.cursor
    try {
      if (!search) return await readPage(cursor)
      do {
        const page = await readPage(cursor)
        items.push(...page.items.filter((item) => item.email.toLowerCase().includes(search)))
        cursor = page.nextCursor ?? undefined
      } while (cursor && items.length < ADMISSION_PAGE_SIZE)
    } catch (error) {
      throw asProductRefusal(error)
    }
    return { items, nextCursor: cursor ?? null }
  }
}
