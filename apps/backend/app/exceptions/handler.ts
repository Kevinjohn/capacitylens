import app from '@adonisjs/core/services/app'
import { errors as authErrors } from '@adonisjs/auth'
import type { Exception } from '@adonisjs/core/exceptions'
import { type HttpContext, ExceptionHandler, errors as httpServerErrors } from '@adonisjs/core/http'
import type { HttpError } from '@adonisjs/core/types/http'
import { errors as limiterErrors } from '@adonisjs/limiter'
import { errors as vineErrors } from '@vinejs/vine'
import { errors as accessControlErrors } from '@kevinjohn/adonisjs-access-control'
import { errors as admissionErrors } from '@kevinjohn/adonisjs-account-admission'
import {
  E_ACCOUNT_KIT,
  E_ACCOUNT_KIT_CAPABILITY_DISABLED,
  E_ACCOUNT_KIT_INVALID_ACCESS_DECISION,
  accountErrorResponse,
} from '@kevinjohn/adonisjs-account-kit'
import { errors as masqueradeErrors } from '@kevinjohn/adonisjs-masquerade'
import { E_ORIGIN_GUARD_REJECTED } from '@kevinjohn/adonisjs-origin-guard'
import { errors as uploadGuardErrors } from '@kevinjohn/adonisjs-upload-guard'
import {
  PasswordConfirmationRequiredException,
  PasswordConfirmationStaleException,
  PasswordConfirmationForbiddenException,
  PasswordConfirmationDeniedException,
  PasswordConfirmationThrottledException,
  InvalidPasswordConfirmationRequestException,
} from '@kevinjohn/adonisjs-confirm-action-with-password'
import ProductException from '#exceptions/product_exception'
import UnexpectedException from '#exceptions/unexpected_exception'
import AccountKitFailureException from '#exceptions/account_kit_failure_exception'
import MasqueradeUnavailableException from '#exceptions/masquerade_unavailable_exception'
import { normalizeRequestMethod, normalizeRoutePattern } from '#services/logging_safety'

// Every API error answers `{ errors: [{ code, message }] }`. Product exceptions and the Access
// Control, Masquerade, Origin Guard and Account Kit exceptions render that body themselves; the
// handler below answers the other package, parser and framework errors in it, keeping each
// package's own code.

/** One answered error: its status, its single error entry and any headers it is sent with. */
interface HttpErrorResponse {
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
 * any other error. Such an exception answers for itself.
 */
function selfRenderedStatus(error: unknown): number | undefined {
  if (
    error instanceof E_ACCOUNT_KIT ||
    error instanceof E_ACCOUNT_KIT_CAPABILITY_DISABLED ||
    error instanceof E_ACCOUNT_KIT_INVALID_ACCESS_DECISION
  ) {
    return accountErrorResponse(error)?.status
  }
  if (
    error instanceof masqueradeErrors.MasqueradeRequestException ||
    error instanceof E_ORIGIN_GUARD_REJECTED
  ) {
    return error.status
  }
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
    error instanceof uploadGuardErrors.E_UPLOAD_INVALID_MULTIPART ||
    error instanceof uploadGuardErrors.E_UPLOAD_TOO_LARGE ||
    error instanceof uploadGuardErrors.E_UPLOAD_UNSUPPORTED_FORMAT ||
    error instanceof uploadGuardErrors.E_UPLOAD_TIMEOUT ||
    error instanceof uploadGuardErrors.E_UPLOAD_TOO_MANY_CONCURRENT ||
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
function mapPackageError(error: unknown): HttpErrorResponse | undefined {
  if (isOwnAnswer(error)) return buildOwnAnswer(error)
  const confirmation = buildConfirmationResponse(error)
  if (confirmation) return confirmation
  return buildParserFailureResponse(error) ?? buildFrameworkCodeResponse(error)
}

export default class HttpExceptionHandler extends ExceptionHandler {
  // Outside production a 500 carries the error's message and stack.
  protected debug = !app.inProduction

  /** Every answer below 500 is an expected refusal and is not logged. */
  protected ignoreStatuses = Array.from({ length: 100 }, (_, offset) => 400 + offset)

  /**
   * Every answer is `{ errors: [{ code, message }] }`. A product exception, a Vine failure and a
   * package exception that renders that body answer for themselves; another package error is
   * answered here with its own code, and anything else is an unexpected 500.
   */
  async handle(error: unknown, ctx: HttpContext) {
    if (
      error instanceof ProductException ||
      error instanceof vineErrors.E_VALIDATION_ERROR ||
      selfRenderedStatus(error) !== undefined
    ) {
      return super.handle(error, ctx)
    }
    const answer = mapPackageError(error)
    if (answer) {
      for (const [name, value] of Object.entries(answer.headers ?? {})) {
        ctx.response.header(name, value)
      }
      return ctx.response.status(answer.status).send({ errors: [answer.entry] })
    }
    if (this.debug && error instanceof Error) {
      return ctx.response.internalServerError({
        errors: [{ code: UnexpectedException.code, message: error.message, stack: error.stack }],
      })
    }
    return super.handle(new UnexpectedException(error), ctx)
  }

  /** Each Vine message is an error entry under the validation code; its field and rule stay. */
  async renderValidationErrorAsJSON(error: HttpError, ctx: HttpContext) {
    const messages: Array<Record<string, unknown>> = error.messages
    ctx.response.status(error.status).send({
      errors: messages.map((message) => ({ code: error.code, ...message })),
    })
  }

  /**
   * Reports what the log may see of an error. A product exception's message is a fixed sentence, so
   * it is reported as it is; anything else reaches the log as an `UnexpectedException` that keeps
   * only its class, frames and causes. A package server fault is reported as the fault it is
   * answered with, and a package refusal below 500 is an expected outcome that is not logged.
   */
  async report(error: unknown, ctx: HttpContext) {
    try {
      const reportable = this.#reportable(error)
      if (reportable) await super.report(reportable, ctx)
    } catch {
      // The server answers only after the report, so a failed report must not stop the answer. The
      // fallback line carries fixed fields only, and a logger that fails again is left alone.
      try {
        ctx.logger.error(
          { event: 'http.request.report_failed', errorType: 'logging_failure' },
          'Private diagnostic logger failed'
        )
      } catch {
        // The answer must survive when the logger and its safe fallback both fail.
      }
    }
  }

  /** Every report names the event, the request method and the route pattern, never the path. */
  protected context(ctx: HttpContext) {
    return {
      ...super.context(ctx),
      event: 'http.request.error',
      method: normalizeRequestMethod(ctx.request.method()),
      path: normalizeRoutePattern(ctx.route?.pattern),
    }
  }

  #reportable(error: unknown) {
    if (error instanceof ProductException || error instanceof vineErrors.E_VALIDATION_ERROR) {
      return error
    }
    const status = selfRenderedStatus(error) ?? mapPackageError(error)?.status
    if (status === undefined) return new UnexpectedException(error)
    if (status < 500) return undefined
    if (error instanceof masqueradeErrors.E_MASQUERADE_UNAVAILABLE) {
      return new MasqueradeUnavailableException(error)
    }
    // The remaining package server faults are Account Kit's and Account Admission's.
    return new AccountKitFailureException(error)
  }
}
