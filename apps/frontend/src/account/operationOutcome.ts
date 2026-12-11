import type { AccountErrorCode } from '@capacitylens/shared/account/errors'
import type { PackageErrorCode } from '@capacitylens/shared/api/httpErrors'

// These currently defined 409 codes prove that the server reached a terminal refusal. A new or
// malformed code stays unknown, so the screen re-reads state instead of reporting a refusal.
const TERMINAL_OPERATION_CONFLICT_CODES = new Set<string>([
  'E_INVITATION_USED',
  'E_CONFLICT',
  'E_AUTHORIZATION_CHANGED',
  'E_IDEMPOTENCY_CONFLICT',
  'E_ACCESS_CONTROL_ALREADY_MEMBER',
  'E_ACCESS_CONTROL_CONFLICT',
  // The View as member context check refuses before any handler runs.
  'E_MASQUERADE_CONTEXT_CHANGED',
] satisfies readonly (AccountErrorCode | PackageErrorCode)[])
// The server refuses an emailed operation without mail delivery before it writes anything.
const TERMINAL_SERVER_CODES = new Set<string>(['E_MAIL_UNAVAILABLE'])

/** Refusals for which the client cannot prove whether an operation committed. */
export function isUnknownAccountOperationOutcome(failure: {
  status: number
  code: string | undefined
}): boolean {
  if (failure.status === 408) return true
  const terminalCodes =
    failure.status >= 500
      ? TERMINAL_SERVER_CODES
      : failure.status === 409
        ? TERMINAL_OPERATION_CONFLICT_CODES
        : null
  if (!terminalCodes) return false
  // Status alone cannot distinguish a terminal refusal from an in-flight operation. The outcome
  // stays unknown unless a readable, known code proves finality.
  return failure.code === undefined || !terminalCodes.has(failure.code)
}
