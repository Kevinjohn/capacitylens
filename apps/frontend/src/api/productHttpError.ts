import { TuyauHTTPError } from '@tuyau/core/client'
import { readHttpError } from '@capacitylens/shared/api/httpErrors'
import type { HttpErrorReading } from '@capacitylens/shared/api/httpErrors'
import { resolveServerErrorMessage } from '@/lib/errorMessage'

/** The product's HTTP boundary; network and abort failures have no HTTP status or body. */
export interface ProductHttpFailure {
  status: number
  body: HttpErrorReading
}

/** Adapts generated-client HTTP failures without relying on its 422 validation convention. */
export function readProductHttpFailure(
  error: unknown,
  fallback: string
): ProductHttpFailure | null {
  if (!(error instanceof TuyauHTTPError) || typeof error.status !== 'number') return null
  const body = readHttpError(error.response, fallback)
  return {
    status: error.status,
    body: { ...body, message: resolveServerErrorMessage(body.code, body.message) },
  }
}
