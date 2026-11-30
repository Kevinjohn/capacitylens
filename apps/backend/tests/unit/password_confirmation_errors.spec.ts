import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import {
  PasswordConfirmationRequiredException,
  PasswordConfirmationStaleException,
  PasswordConfirmationForbiddenException,
  PasswordConfirmationDeniedException,
  PasswordConfirmationThrottledException,
  InvalidPasswordConfirmationRequestException,
  SessionRegistryRequiredException,
} from '@kevinjohn/adonisjs-confirm-action-with-password'
import { InvalidArgumentsException } from '@adonisjs/core/exceptions'
import HttpExceptionHandler from '#exceptions/handler'
import { inProduction } from '#tests/helpers/unit/error_answers'
import { errorBody } from '#tests/helpers/http_errors'
import loggerConfig, { describeFailure } from '#config/logger'

const internal = errorBody('E_INTERNAL_SERVER_ERROR', 'Internal server error.')
test.group('password confirmation errors', () => {
  for (const [error, status, expected] of [
    [
      new PasswordConfirmationRequiredException(),
      403,
      errorBody('E_PASSWORD_CONFIRMATION_REQUIRED', 'Confirm this action again.'),
    ],
    [
      new PasswordConfirmationStaleException(),
      403,
      errorBody('E_PASSWORD_CONFIRMATION_STALE', 'Confirm this action again.'),
    ],
    [
      new PasswordConfirmationForbiddenException(),
      403,
      errorBody('E_PASSWORD_CONFIRMATION_FORBIDDEN', 'This action is not allowed.'),
    ],
    [
      new PasswordConfirmationDeniedException(),
      403,
      errorBody('E_PASSWORD_CONFIRMATION_DENIED', 'Incorrect password.'),
    ],
    [
      new PasswordConfirmationThrottledException(1200),
      429,
      errorBody('E_PASSWORD_CONFIRMATION_THROTTLED', 'Too many attempts. Try again in 20 minutes.'),
    ],
    [
      new PasswordConfirmationThrottledException(0.4),
      429,
      errorBody('E_PASSWORD_CONFIRMATION_THROTTLED', 'Too many attempts. Try again in 1 minute.'),
    ],
    [
      new InvalidPasswordConfirmationRequestException('PRIVATE_INPUT'),
      400,
      errorBody('E_PASSWORD_CONFIRMATION_INVALID_REQUEST', 'Invalid password confirmation.'),
    ],
    // The package refuses its own configuration with the framework's exception.
    [new InvalidArgumentsException('PRIVATE_CONFIG'), 500, internal],
    [new SessionRegistryRequiredException(), 500, internal],
  ] as const) {
    test(`proof error ${error.code} preserves its complete response and reporting classification`, async ({
      assert,
    }) => {
      let actualStatus: number | undefined
      let body: unknown
      const headers: Record<string, string> = {}
      const reports: Array<Record<string, unknown>> = []
      const ctx = {
        request: { method: () => 'POST', id: () => undefined },
        route: { pattern: '/api/v1/auth/password-confirmation' },
        logger: { log: (_level: string, fields: Record<string, unknown>) => reports.push(fields) },
        response: {
          header(name: string, value: string) {
            headers[name] = value
          },
          status(code: number) {
            actualStatus = code
            return {
              send: (value: unknown) => {
                body = value
              },
            }
          },
          internalServerError(value: unknown) {
            actualStatus = 500
            body = value
          },
        },
      } as unknown as HttpContext
      const answer = async () => {
        const handler = new HttpExceptionHandler()
        await handler.handle(error, ctx)
        await handler.report(error, ctx)
      }
      await (status === 500 ? inProduction(answer) : answer())
      assert.equal(actualStatus, status)
      assert.deepEqual(body, expected)
      const retryAfter =
        error instanceof PasswordConfirmationThrottledException
          ? { 'Retry-After': String(Math.max(1, Math.ceil(error.retryAfterSeconds))) }
          : {}
      assert.deepEqual(headers, retryAfter)
      assert.lengthOf(reports, status === 500 ? 1 : 0)
      if (status === 500) {
        const { err, ...fields } = reports[0]!
        assert.deepEqual(fields, {
          event: 'http.request.error',
          method: 'POST',
          path: '/api/v1/auth/password-confirmation',
        })
        assert.deepEqual(loggerConfig.loggers.app.serializers!.err!(err), {
          errorType: 'unexpected',
          status: 500,
          ...describeFailure(error),
        })
      }
    })
  }
})
