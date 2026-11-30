import { readErrorCode, readErrorMessage } from '@capacitylens/shared/api/httpErrors'
import { resolveServerErrorMessage } from '@/lib/errorMessage'

/**
 * Read the server's user-facing error from a failed response.
 * The response is cloned, so the caller can still read the original.
 * Invalid or unreadable JSON returns undefined so callers can use a fallback.
 */
export async function readApiError(res: Response): Promise<string | undefined> {
  let readable: Response
  try {
    if (res.bodyUsed) return undefined
    readable = res.clone()
  } catch {
    // A locked body cannot be cloned; callers still handle the original response with a fallback message.
    return undefined
  }
  // Unreadable JSON loses only the optional server detail; callers still handle the response.
  const body: unknown = await readable.json().catch(() => null)
  return extractApiErrorMessage(body)
}

/** Best-effort read of a string API error code without consuming the response body. */
export async function readApiErrorCode(res: Response): Promise<string | null> {
  if (res.bodyUsed) return null
  let readable: Response
  try {
    readable = res.clone()
  } catch {
    // Classification is optional; the caller still handles the original response and its failure.
    return null
  }
  // Unreadable JSON loses only the optional classification.
  const body: unknown = await readable.json().catch(() => null)
  return readErrorCode(body) ?? null
}

/**
 * Validate an already-decoded API error body without reading a response: the first error entry's
 * sentence, in the product's words for a package code.
 */
export function extractApiErrorMessage(body: unknown): string | undefined {
  const message = readErrorMessage(body)?.trim()
  if (!message) return undefined
  return resolveServerErrorMessage(readErrorCode(body), message)
}
