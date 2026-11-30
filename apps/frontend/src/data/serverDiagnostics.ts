import { requestApi } from '@/api/queryClient'

/** One server diagnostics read: the decoded body, or null when it was unreadable, and when it ran. */
export interface ServerDiagnosticsObservation {
  response: unknown
  observedAt: string
}

/**
 * Reads the server's diagnostics once. The body is left for `readDiagnostics` to validate, so a
 * refused or unreadable answer still yields an observation that the fixed projection reports.
 *
 * @throws The fetch failure when the server cannot be reached.
 */
export async function readServerDiagnostics(
  signal?: AbortSignal
): Promise<ServerDiagnosticsObservation> {
  const result = await requestApi('api.diagnostics.show', signal ? { signal } : {})
  // A 200 answer is wrapped in `data`; the 503 answer is flat. An unreadable refusal body is null,
  // which the fixed projection reports as an unavailable server.
  return {
    response: result.ok ? result.data.data : result.failure.body,
    observedAt: new Date().toISOString(),
  }
}
