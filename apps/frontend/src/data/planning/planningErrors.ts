import { MASQUERADE_ERROR_CODES } from '@capacitylens/shared/domain/masquerade'

/** The failure a planning transport throws when the cache must act on it; see `PlanningTransport`. */
export class PlanningCacheError extends Error {
  readonly code: string | undefined
  readonly status: number | undefined
  readonly uncertain: boolean
  readonly restorableItemCount: number | undefined

  constructor(
    message: string,
    code?: string,
    status?: number,
    uncertain = false,
    restorableItemCount?: number
  ) {
    super(message)
    this.name = 'PlanningCacheError'
    this.code = code
    this.status = status
    this.uncertain = uncertain
    this.restorableItemCount = restorableItemCount
  }
}

/** Reads the code, status and message of any thrown planning failure. */
export function getErrorDetails(error: unknown): {
  code?: string
  status?: number
  message: string
} {
  if (error !== null && typeof error === 'object') {
    const candidate = error as {
      code?: unknown
      status?: unknown
      statusCode?: unknown
      message?: unknown
    }
    return {
      ...(typeof candidate.code === 'string' ? { code: candidate.code } : {}),
      ...(typeof candidate.status === 'number'
        ? { status: candidate.status }
        : typeof candidate.statusCode === 'number'
          ? { status: candidate.statusCode }
          : {}),
      message:
        typeof candidate.message === 'string' ? candidate.message : 'Planning request failed.',
    }
  }
  return { message: error instanceof Error ? error.message : 'Planning request failed.' }
}

/** True for a refusal that a newer planning revision answers: `E_STALE_REVISION`, or any other
 * 409 except a stale View as member context, which the person is told about instead. */
export function isStaleRevisionRefusal({ code, status }: { code?: string; status?: number }) {
  return (
    code === 'E_STALE_REVISION' ||
    (status === 409 && code !== MASQUERADE_ERROR_CODES.contextChanged)
  )
}

/** Signals an explicit cancelled save to editors whose public update action returns no value. */
export class PlanningSaveCancelledError extends Error {
  constructor() {
    super('The planning save was cancelled.')
    this.name = 'PlanningSaveCancelledError'
  }
}
