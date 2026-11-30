import { readErrorCode, readErrorMessage } from '@capacitylens/shared/api/httpErrors'
import { resolveServerErrorMessage } from '@/lib/errorMessage'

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
 * The first error entry's sentence of a decoded API error body, in the product's words for a
 * package code; undefined when the body carries no non-blank sentence.
 */
export function extractApiErrorMessage(body: unknown): string | undefined {
  const message = readErrorMessage(body)?.trim()
  if (!message) return undefined
  return resolveServerErrorMessage(readErrorCode(body), message)
}
