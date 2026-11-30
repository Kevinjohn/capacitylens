import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import type { AccountAdmission } from '@kevinjohn/adonisjs-account-admission'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import {
  E_ACCOUNT_KIT_INVALID_INPUT,
  E_ACCOUNT_KIT_USER_NOT_FOUND,
} from '@kevinjohn/adonisjs-account-kit/errors'

/**
 * The `InvalidArgumentsException` messages Account Admission 0.2 raises for a request it refuses:
 * an unknown subject or actor, or a malformed listing query. Any other argument error comes from a
 * fault (an `authorize` callback, the admission config, a missing transaction) and stays a server
 * fault, so the handler reports it.
 */
const REFUSAL_MESSAGES = new Set([
  'Unknown actor',
  'Invalid admission page limit',
  'Invalid admission status',
  'Invalid admission cursor',
])

/**
 * Keeps the 404 and 422 answers the Kit gave before admission left it, for the refusals above only.
 */
function asKitRefusal(error: unknown) {
  if (!(error instanceof InvalidArgumentsException)) return error
  if (error.message === 'User not found') return new E_ACCOUNT_KIT_USER_NOT_FOUND()
  if (REFUSAL_MESSAGES.has(error.message)) return new E_ACCOUNT_KIT_INVALID_INPUT(error.message)
  return error
}

/** Owner and Admin admission decisions and the queue they decide, applied through Account Admission. */
export class AdmissionDecisionService {
  /** Applies an Owner or Admin admission decision to an account. */
  async decide(input: {
    actorId: string | number
    userId: string
    decision: 'approve' | 'reject' | 'revoke'
  }) {
    try {
      const record = await admission[input.decision]({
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
      return await admission.list(input)
    } catch (error) {
      throw asKitRefusal(error)
    }
  }
}
