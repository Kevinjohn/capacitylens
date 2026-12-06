import { isRecord } from '../lib/isRecord.js'

/** Product codes consumed by browser flows; dependency and future codes remain open on the wire. */
export const PRODUCT_ERROR_CODES = [
  'E_INVALID_JSON',
  'E_INVALID_JSON_SHAPE',
  'E_PAYLOAD_TOO_LARGE',
  'E_UNSUPPORTED_MEDIA_TYPE',
  'E_NOT_FOUND',
  'E_FORBIDDEN',
  'E_PASSWORD_CONFIRMATION_REQUIRED',
  'E_FIRST_COMPANY_PENDING',
  'E_IDENTITY_AUTHORIZATION_DENIED',
  'E_ACCOUNT_MEMBERSHIP_LOST',
  'E_AUTHORIZATION_DENIED',
  'E_STALE_REVISION',
  'E_MUTATION_ID_REUSED',
  'E_NO_CHANGE',
  'E_RESTORATION_CONFIRMATION_REQUIRED',
  'E_RESTORATION_CONFIRMATION_STALE',
  'E_PLANNING_CONFLICT',
  'E_SIGN_IN_REQUIRED',
  'E_PASSWORD_CONFIRMATION_DENIED',
  'E_INVALID_TOKEN',
  'E_MAIL_UNAVAILABLE',
  'E_EMAIL_IN_USE',
  'E_VERIFICATION_COMMITTED',
  'E_CREDENTIAL_UPDATE_COMMITTED',
  'E_ACCOUNT_DELETION_COMMITTED',
] as const

/** Known product codes are deliberately separate from arbitrary dependency response codes. */
export type ProductErrorCode = (typeof PRODUCT_ERROR_CODES)[number]

/**
 * Package codes the browser reads, sent as each package names them: Access Control, Masquerade,
 * Account Admission, the password confirmations, the origin guard and the rate limiter. Account
 * Kit's codes remain open on the wire.
 */
export const PACKAGE_ERROR_CODES = [
  'E_ACCESS_CONTROL_FORBIDDEN',
  'E_ACCESS_CONTROL_SELF_MANAGEMENT',
  'E_ACCESS_CONTROL_OWNER_PROTECTED',
  'E_ACCESS_CONTROL_RANK_TOO_LOW',
  'E_ACCESS_CONTROL_NOT_A_MEMBER',
  'E_ACCESS_CONTROL_USER_NOT_FOUND',
  'E_ACCESS_CONTROL_SCOPE_NOT_FOUND',
  'E_ACCESS_CONTROL_ALREADY_MEMBER',
  'E_ACCESS_CONTROL_LAST_OWNER',
  'E_ACCESS_CONTROL_CONFLICT',
  'E_MASQUERADE_UNAUTHENTICATED',
  'E_MASQUERADE_NOT_ALLOWED',
  'E_MASQUERADE_ACTION_BLOCKED',
  'E_MASQUERADE_ALREADY_ACTIVE',
  'E_MASQUERADE_CONTEXT_CHANGED',
  'E_MASQUERADE_ENDED',
  'E_MASQUERADE_CONTEXT_REQUIRED',
  'E_MASQUERADE_INVALID_INPUT',
  'E_MASQUERADE_UNAVAILABLE',
  'E_ADMISSION_REQUIRED',
  'E_ADMISSION_FORBIDDEN',
  'E_ADMISSION_CONFLICT',
  'E_ADMISSION_INVALID_TRANSITION',
  'E_ADMISSION_INVITATION_ALREADY_RECORDED',
  'E_ADMISSION_BOOTSTRAP_APPROVAL_CHANGED',
  'E_ADMISSION_POST_COMMIT',
  'E_PASSWORD_CONFIRMATION_STALE',
  'E_PASSWORD_CONFIRMATION_FORBIDDEN',
  'E_PASSWORD_CONFIRMATION_THROTTLED',
  'E_PASSWORD_CONFIRMATION_INVALID_REQUEST',
  'E_ORIGIN_GUARD_REJECTED',
  'E_TOO_MANY_REQUESTS',
] as const

/** A package code the browser reads. */
export type PackageErrorCode = (typeof PACKAGE_ERROR_CODES)[number]

/** One error entry: a stable code, a sentence safe to show, and any field its code documents. */
export interface HttpErrorEntry {
  code: string
  message: string
  decision?: object
  committed?: boolean
  restorableItemCount?: number
}

/** Every API error response body, whatever answered it. */
export interface HttpErrorBody {
  errors: HttpErrorEntry[]
}

/** Known product entries expose only their own metadata. */
export type ProductHttpErrorEntry =
  | {
      code: Exclude<
        ProductErrorCode,
        | 'E_RESTORATION_CONFIRMATION_REQUIRED'
        | 'E_RESTORATION_CONFIRMATION_STALE'
        | 'E_VERIFICATION_COMMITTED'
        | 'E_CREDENTIAL_UPDATE_COMMITTED'
        | 'E_ACCOUNT_DELETION_COMMITTED'
      >
      message: string
    }
  | {
      code: 'E_RESTORATION_CONFIRMATION_REQUIRED' | 'E_RESTORATION_CONFIRMATION_STALE'
      message: string
      restorableItemCount: number
    }
  | {
      code:
        | 'E_VERIFICATION_COMMITTED'
        | 'E_CREDENTIAL_UPDATE_COMMITTED'
        | 'E_ACCOUNT_DELETION_COMMITTED'
      message: string
      committed: true
    }

/** A product error body: one known product entry. */
export interface ProductHttpErrorBody {
  errors: [ProductHttpErrorEntry]
}

/** What a browser boundary reads of an error body; the code is absent when the body has none. */
export type HttpErrorReading = Omit<HttpErrorEntry, 'code'> & { code?: string }

/** The first entry of an error body, when the value is one. */
function readFirstEntry(value: unknown): Record<string, unknown> | undefined {
  if (!isRecord(value) || !Array.isArray(value.errors)) return undefined
  const first: unknown = value.errors[0]
  return isRecord(first) ? first : undefined
}

/** The first entry's message, the sentence every error answer carries. */
export function readErrorMessage(value: unknown): string | undefined {
  const message = readFirstEntry(value)?.message
  return typeof message === 'string' ? message : undefined
}

/** The first entry's code. */
export function readErrorCode(value: unknown): string | undefined {
  const code = readFirstEntry(value)?.code
  return typeof code === 'string' ? code : undefined
}

/** Narrows untrusted HTTP JSON without changing status or mistaking transport failures for responses. */
export function readHttpError(value: unknown, fallback: string): HttpErrorReading {
  const entry = readFirstEntry(value) ?? {}
  return {
    message: typeof entry.message === 'string' ? entry.message : fallback,
    ...(typeof entry.code === 'string' ? { code: entry.code } : {}),
    ...(isRecord(entry.decision) ? { decision: entry.decision } : {}),
    ...(typeof entry.committed === 'boolean' ? { committed: entry.committed } : {}),
    ...(typeof entry.restorableItemCount === 'number' &&
    Number.isSafeInteger(entry.restorableItemCount) &&
    entry.restorableItemCount >= 0
      ? { restorableItemCount: entry.restorableItemCount }
      : {}),
  }
}
