import { isIsoInstant } from '@capacitylens/shared/account/types'
import type { ApiResult } from '@/api/queryClient'
import { isUnknownAccountOperationOutcome } from './operationOutcome'

/**
 * The shared shape of every account-administration answer. Kept apart from the operations
 * themselves so a second boundary module, the ownership transfer ceremony, reads the same outcomes
 * without importing the operation surface it sits beside, which would be a cycle.
 */
export type TeamAccessResult<T> =
  | { kind: 'ok'; status: number; value: T }
  | { kind: 'rejected'; status: number; message: string | null }
  | { kind: 'unknown'; status: number; message: string | null }

/** Uses the server message only for a decoded refusal; ambiguous outcomes use the operation fallback. An empty refusal message also falls back. */
export function resolveRefusalMessage<T>(result: TeamAccessResult<T>, fallback: string): string {
  return result.kind === 'rejected' && result.message ? result.message : fallback
}

/** Checks whether an input is a valid ISO instant. */
export const isTimestamp = isIsoInstant

/** A read's answer: its selected value, or the server's refusal. */
export function readResult<Data, T>(
  result: ApiResult<Data>,
  select: (data: Data) => T
): TeamAccessResult<T> {
  if (result.ok) return { kind: 'ok', status: result.status, value: select(result.data) }
  return {
    kind: 'rejected',
    status: result.failure.status,
    message: result.failure.message ?? null,
  }
}

/**
 * An operation's answer, distinguishing a refusal from an unknown outcome. A refusal with
 * `ambiguousStatus` is always an unknown outcome, whatever its body says.
 */
export function readOperationResult<Data, T>(
  result: ApiResult<Data>,
  select: (data: Data) => T,
  ambiguousStatus?: number
): TeamAccessResult<T> {
  if (result.ok) return { kind: 'ok', status: result.status, value: select(result.data) }
  const { status, message } = result.failure
  const unknown = status === ambiguousStatus || isUnknownAccountOperationOutcome(result.failure)
  return { kind: unknown ? 'unknown' : 'rejected', status, message: message ?? null }
}
