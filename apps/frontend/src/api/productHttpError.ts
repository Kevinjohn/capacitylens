import { TuyauHTTPError } from '@tuyau/core/client'
import { readHttpError } from '@capacitylens/shared/api/httpErrors'
import { extractApiErrorMessage } from '@/lib/readApiError'

/**
 * A request the server answered with a non-2xx status: the status and the first entry of the
 * `{ errors: [{ code, message }] }` body. Network and abort failures have no status and are not
 * failures of this kind.
 */
export interface ApiFailure {
  status: number
  code: string | undefined
  /** The sentence to show, in the product's words for a package code; undefined when none came. */
  message: string | undefined
  committed?: boolean
  decision?: object
  restorableItemCount?: number
  /** The decoded body as sent, for the fields an entry's code documents. */
  body: unknown
}

/** A success whose body could not be read or decoded. */
export class UnreadableResponseError extends Error {
  readonly status: number

  constructor(status: number) {
    super('The server returned an invalid response.')
    this.name = 'UnreadableResponseError'
    this.status = status
  }
}

/**
 * What the API client's JSON parser returns for a body that is not JSON, so an unreadable body is
 * never mistaken for a JSON `null`.
 */
export const UNREADABLE_JSON = Symbol('unreadable-json')

/** A refusal whose body could not be read keeps its status and nothing else. */
export function unreadableFailure(status: number): ApiFailure {
  return { status, code: undefined, message: undefined, body: null }
}

/** Decode a JSON body the client read as text because it came under another content type. */
export function decodeBody(response: unknown): unknown {
  if (typeof response !== 'string') return response
  try {
    return JSON.parse(response) as unknown
  } catch {
    return response
  }
}

/**
 * Maps a generated-client HTTP failure to its status and error entry, or null for anything else.
 * It does not rely on the client's 422 validation convention.
 */
export function readApiFailure(error: unknown): ApiFailure | null {
  if (!(error instanceof TuyauHTTPError) || typeof error.status !== 'number') return null
  if (error.response === UNREADABLE_JSON) return unreadableFailure(error.status)
  const body = decodeBody(error.response)
  const entry = readHttpError(body, '')
  return {
    ...entry,
    status: error.status,
    code: entry.code,
    message: extractApiErrorMessage(body),
    body,
  }
}
