import { inject } from '@adonisjs/core'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import type { Logger } from '@adonisjs/core/logger'
import db from '@adonisjs/lucid/services/db'
import { TransactionManager } from '@kevinjohn/adonisjs-account-kit/transaction'
import type { AccountAdmission } from '@kevinjohn/adonisjs-account-admission'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import NotFoundException from '#exceptions/not_found_exception'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'
import { AdmissionMembershipService } from '#services/membership/admission_membership_service'

/**
 * Besides `User not found`, the `InvalidArgumentsException` messages Account Admission raises
 * for a request it refuses: an unknown actor, or a listing query it cannot read. Any other argument
 * error comes from a fault (an `authorize` callback, the admission config, a missing transaction)
 * and stays a server fault, so the handler reports it.
 */
const INVALID_REQUEST_MESSAGES = new Set([
  'Unknown actor',
  'Invalid admission page limit',
  'Invalid admission status',
  'Invalid admission cursor',
])

/**
 * Answers the refusals above with the product's own exceptions, 404 for an account that does not
 * exist and 422 for the rest, and the sentence the screens have always shown for them.
 */
function asProductRefusal(error: unknown) {
  if (!(error instanceof InvalidArgumentsException)) return error
  if (error.message === 'User not found') return new NotFoundException('Account request rejected.')
  if (INVALID_REQUEST_MESSAGES.has(error.message)) {
    return new ValidationRefusalException('Account request rejected.')
  }
  return error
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
    userId: string
    decision: 'approve' | 'reject'
    /** The request's logger, so a failed grant is reported with its request id. */
    logger: Logger
  }) {
    try {
      const record = await admission[input.decision]({
        actorId: input.actorId,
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

  /** One page of the admission requests the actor may decide. */
  async listRequests(input: Parameters<AccountAdmission['list']>[0]) {
    try {
      return await admission.list(input)
    } catch (error) {
      throw asProductRefusal(error)
    }
  }
}
