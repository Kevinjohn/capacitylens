import { inject } from '@adonisjs/core'
import type { Logger } from '@adonisjs/core/logger'
import db from '@adonisjs/lucid/services/db'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { TransactionManager } from '@kevinjohn/adonisjs-account-kit/transaction'
import type { CurrentAccountInput } from '@kevinjohn/adonisjs-account-kit/types'
import {
  errors as admissionErrors,
  type AdmissionActorInput,
  type AdmissionApprovalStatus,
} from '@kevinjohn/adonisjs-account-admission'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import {
  ADMISSION_QUEUE_STATUSES,
  compareAdmissionQueueEntries,
  type AdmissionQueueStatus,
} from '@capacitylens/shared/account/types'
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

/** A projected admission queue entry returned by the combined Team & access read. */
export interface TeamAdmissionRequest {
  userId: string
  email: string
  requestedAt: string | null
  invitedRole: string | null
  approval: AdmissionQueueStatus
}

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
        return account.id
      },
    }
  }

  /** One page of the admission requests the actor may decide. */
  async listRequests(input: {
    actorId: string | number
    /** The caller's sign-in, rechecked live inside the listing. */
    current: CurrentAccountInput
    status?: AdmissionApprovalStatus
    cursor?: string
    limit: number
  }) {
    const { actorId, current, ...query } = input
    try {
      return await admission.list({ ...query, ...this.#liveCredential(actorId, current) })
    } catch (error) {
      throw asProductRefusal(error)
    }
  }

  /**
   * Every pending, declined and revoked admission request, in the shared queue order so a
   * browser cache patch can place a decided request where the next read will.
   */
  async listAllRequests(input: {
    actorId: string | number
    /** The caller's sign-in, rechecked live inside each page read. */
    current: CurrentAccountInput
  }): Promise<TeamAdmissionRequest[]> {
    const requestsByUserId = new Map<string, TeamAdmissionRequest>()
    for (const status of ADMISSION_QUEUE_STATUSES) {
      let cursor: string | undefined
      do {
        const page = await this.listRequests({
          actorId: input.actorId,
          current: input.current,
          status,
          cursor,
          limit: 100,
        })
        for (const item of page.items) {
          const userId = String(item.userId)
          // Keep one entry per user if a concurrent decision moves a row between status scans.
          requestsByUserId.delete(userId)
          requestsByUserId.set(userId, {
            userId,
            email: item.email,
            requestedAt: item.requestedAt,
            invitedRole: item.invitation?.role ?? null,
            approval: status,
          })
        }
        cursor = page.nextCursor ?? undefined
      } while (cursor)
    }
    return [...requestsByUserId.values()].sort(compareAdmissionQueueEntries)
  }
}
