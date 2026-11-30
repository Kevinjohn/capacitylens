import { inject } from '@adonisjs/core'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import { AccountAdmission } from '@kevinjohn/adonisjs-account-admission'
import {
  E_ACCOUNT_KIT_INVALID_INPUT,
  E_ACCOUNT_KIT_USER_NOT_FOUND,
} from '@kevinjohn/adonisjs-account-kit/errors'

/**
 * Account Admission refuses an unknown account or a malformed query with the framework's
 * `InvalidArgumentsException`; the Kit's own refusals keep the 404 and 422 answers it gave before
 * admission left the Kit.
 */
function asKitRefusal(error: unknown) {
  if (!(error instanceof InvalidArgumentsException)) return error
  return error.message === 'User not found'
    ? new E_ACCOUNT_KIT_USER_NOT_FOUND()
    : new E_ACCOUNT_KIT_INVALID_INPUT(error.message)
}

/** Owner and Admin admission decisions and the queue they decide, applied through Account Admission. */
@inject()
export class AdmissionDecisionService {
  #admission: AccountAdmission

  constructor(admission: AccountAdmission) {
    this.#admission = admission
  }

  /** Applies an Owner or Admin admission decision to an account. */
  async decide(input: {
    actorId: string | number
    userId: string
    decision: 'approve' | 'reject' | 'revoke'
  }) {
    try {
      const record = await this.#admission[input.decision]({
        actorId: input.actorId,
        userId: input.userId,
      })
      return { userId: String(record.userId), approval: record.approval }
    } catch (error) {
      throw asKitRefusal(error)
    }
  }

  /** One page of the admission requests the actor may decide. */
  async listRequests(input: Parameters<AccountAdmission['list']>[0]) {
    try {
      return await this.#admission.list(input)
    } catch (error) {
      throw asKitRefusal(error)
    }
  }
}
