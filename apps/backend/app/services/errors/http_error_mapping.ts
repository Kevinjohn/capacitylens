// Every API error answers `{ errors: [{ code, message }] }`. Product exceptions and the Access
// Control, Masquerade and Account Kit exceptions render that body themselves; the exception handler
// answers the package, parser and framework errors below in it, keeping each package's own code.

import { errors as authErrors } from '@adonisjs/auth'
import type { Exception } from '@adonisjs/core/exceptions'
import { errors as httpServerErrors } from '@adonisjs/core/http'
import { errors as limiterErrors } from '@adonisjs/limiter'
import { CompanyExportError } from '@capacitylens/shared/data/companyExport'
import { errors as accessControlErrors } from '@kevinjohn/adonisjs-access-control'
import { errors as admissionErrors } from '@kevinjohn/adonisjs-account-admission'
import {
  E_ACCOUNT_KIT,
  E_ACCOUNT_KIT_INVALID_ACCESS_DECISION,
  accountErrorResponse,
} from '@kevinjohn/adonisjs-account-kit'
import { errors as masqueradeErrors } from '@kevinjohn/adonisjs-masquerade'
import { E_ORIGIN_GUARD_REJECTED } from '@kevinjohn/adonisjs-origin-guard'
import {
  PasswordConfirmationRequiredException,
  PasswordConfirmationStaleException,
  PasswordConfirmationForbiddenException,
  PasswordConfirmationDeniedException,
  PasswordConfirmationThrottledException,
  InvalidPasswordConfirmationRequestException,
} from '@kevinjohn/adonisjs-confirm-action-with-password'

/** One answered error: its status, its single error entry and any headers it is sent with. */
export interface HttpErrorResponse {
  status: number
  entry: { code: string; message: string } & Record<string, unknown>
  headers?: Record<string, string>
}

// Product callers check roles, statuses and targets before they call the package, so these Access
// Control exceptions report a programming fault, never a refusal.
const accessControlFaults = new Set([
  'E_ACCESS_CONTROL',
  'E_ACCESS_CONTROL_UNKNOWN_ROLE',
  'E_ACCESS_CONTROL_INVALID_INPUT',
  'E_ACCESS_CONTROL_INVALID_CONFIG',
  'E_ACCESS_CONTROL_OWNER_DISABLED',
  'E_ACCESS_CONTROL_SCOPE_NOT_EMPTY',
])

/**
 * The status a package exception that renders its own error body answers with, or `undefined` for
 * any other error. The exception handler lets such an exception answer for itself.
 */
export function selfRenderedStatus(error: unknown): number | undefined {
  if (error instanceof E_ACCOUNT_KIT || error instanceof E_ACCOUNT_KIT_INVALID_ACCESS_DECISION) {
    return accountErrorResponse(error)?.status
  }
  if (error instanceof masqueradeErrors.MasqueradeRequestException) return error.status
  if (
    error instanceof accessControlErrors.E_ACCESS_CONTROL &&
    !accessControlFaults.has(error.code)
  ) {
    return error.status
  }
}

/** The package refusals answered with their own status, code and message. */
function isOwnAnswer(error: unknown): error is Exception & { code: string } {
  return (
    error instanceof admissionErrors.E_ADMISSION ||
    error instanceof E_ORIGIN_GUARD_REJECTED ||
    error instanceof PasswordConfirmationRequiredException ||
    error instanceof PasswordConfirmationStaleException ||
    error instanceof PasswordConfirmationForbiddenException ||
    error instanceof PasswordConfirmationDeniedException ||
    error instanceof limiterErrors.E_TOO_MANY_REQUESTS
  )
}

function buildOwnAnswer(error: Exception & { code: string }): HttpErrorResponse {
  const entry = {
    code: error.code,
    message: error.message,
    // The limited screens explain an admission decision; a committed change says so.
    ...(error instanceof admissionErrors.E_ADMISSION_REQUIRED ? { decision: error.decision } : {}),
    ...(error instanceof admissionErrors.E_ADMISSION_POST_COMMIT ? { committed: true } : {}),
  }
  // Admission refusals keep the headers Account Kit sent with them before Account Admission left it.
  if (error instanceof admissionErrors.E_ADMISSION) {
    return {
      status: error.status,
      entry,
      headers: { 'Vary': 'Accept', 'Cache-Control': 'no-store' },
    }
  }
  if (error instanceof limiterErrors.E_TOO_MANY_REQUESTS) {
    const headers = Object.fromEntries(
      Object.entries(error.getDefaultHeaders()).map(([name, value]) => [name, String(value)])
    )
    return { status: error.status, entry, headers }
  }
  return { status: error.status, entry }
}

function buildConfirmationResponse(error: unknown): HttpErrorResponse | undefined {
  // The sentence names the wait the `Retry-After` header carries.
  if (error instanceof PasswordConfirmationThrottledException) {
    const seconds = Math.max(1, Math.ceil(error.retryAfterSeconds))
    const minutes = Math.ceil(seconds / 60)
    return {
      status: 429,
      headers: { 'Retry-After': String(seconds) },
      entry: {
        code: PasswordConfirmationThrottledException.code,
        message: `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
      },
    }
  }
  // The package's message names the private reason, so a fixed sentence is sent instead.
  if (error instanceof InvalidPasswordConfirmationRequestException) {
    return {
      status: 400,
      entry: {
        code: InvalidPasswordConfirmationRequestException.code,
        message: 'Invalid password confirmation.',
      },
    }
  }
}

// `@adonisjs/bodyparser` and `inflation` export no error classes, so the parser failures below
// are recognised by their status with the parser's own fixed text or code.
function buildParserFailureResponse(error: unknown): HttpErrorResponse | undefined {
  if (
    error instanceof Error &&
    'status' in error &&
    error.status === 415 &&
    error.message.startsWith('Unsupported Content-Encoding:')
  ) {
    return {
      status: 415,
      entry: { code: 'E_UNSUPPORTED_MEDIA_TYPE', message: 'Unsupported media type.' },
    }
  }
  if (
    error instanceof SyntaxError &&
    'status' in error &&
    error.status === 400 &&
    'body' in error &&
    typeof error.body === 'string'
  ) {
    return {
      status: 400,
      entry: { code: 'E_INVALID_JSON', message: 'Request body must be valid JSON.' },
    }
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    error.status === 422 &&
    'message' in error &&
    error.message === 'Invalid JSON, only supports object and array'
  ) {
    return {
      status: 400,
      entry: { code: 'E_INVALID_JSON_SHAPE', message: 'Request JSON must be an object or array.' },
    }
  }
}

function buildFrameworkCodeResponse(error: unknown): HttpErrorResponse | undefined {
  if (typeof error !== 'object' || error === null) return
  if (error instanceof authErrors.E_UNAUTHORIZED_ACCESS) {
    return { status: 401, entry: { code: 'E_SIGN_IN_REQUIRED', message: 'Sign-in required.' } }
  }
  const code = 'code' in error ? error.code : undefined
  if (error instanceof httpServerErrors.E_ROUTE_NOT_FOUND) {
    return { status: 404, entry: { code: 'E_NOT_FOUND', message: 'Not found.' } }
  }
  if (code === 'E_REQUEST_ENTITY_TOO_LARGE') {
    return {
      status: 413,
      entry: { code: 'E_PAYLOAD_TOO_LARGE', message: 'Request body is too large.' },
    }
  }
  if (code === 'E_ENCODING_UNSUPPORTED') {
    return {
      status: 415,
      entry: { code: 'E_UNSUPPORTED_MEDIA_TYPE', message: 'Unsupported media type.' },
    }
  }
}

/**
 * The answer to each package, parser or framework error the handler answers itself, in precedence
 * order; `undefined` for anything else.
 */
export function mapPackageError(error: unknown): HttpErrorResponse | undefined {
  if (isOwnAnswer(error)) return buildOwnAnswer(error)
  const confirmation = buildConfirmationResponse(error)
  if (confirmation) return confirmation
  // Shared code holds no backend code (departure 1), so the export format's own error is answered here.
  if (error instanceof CompanyExportError) {
    return { status: 400, entry: { code: 'E_INVALID_IMPORT', message: error.message } }
  }
  return buildParserFailureResponse(error) ?? buildFrameworkCodeResponse(error)
}
