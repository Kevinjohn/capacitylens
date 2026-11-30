import { inject } from '@adonisjs/core'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import type { AccountAdmission } from '@kevinjohn/adonisjs-account-admission'
import { E_ADMISSION_FORBIDDEN } from '@kevinjohn/adonisjs-account-admission/errors'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import { AdmissionRuleService } from '#services/account_kit/admission_rule_service'
import NotFoundException from '#exceptions/not_found_exception'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'

/**
 * Besides `User not found`, the `InvalidArgumentsException` messages Account Admission 0.2 raises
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
  #admissionRules: AdmissionRuleService

  constructor(admissionRules: AdmissionRuleService) {
    this.#admissionRules = admissionRules
  }

  /**
   * Applies an Owner or Admin admission decision to an account. The caller's authority is checked
   * before Account Admission looks the account up, so a caller without it is refused with 403
   * whether or not the account exists; Account Admission still applies the per-account rules.
   */
  async decide(input: {
    actorId: string | number
    userId: string
    decision: 'approve' | 'reject' | 'revoke'
  }) {
    if (!(await this.#admissionRules.canDecideAdmission(String(input.actorId)))) {
      throw new E_ADMISSION_FORBIDDEN()
    }
    try {
      const record = await admission[input.decision]({
        actorId: input.actorId,
        userId: input.userId,
      })
      return { userId: String(record.userId), approval: record.approval }
    } catch (error) {
      throw asProductRefusal(error)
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
