import { errors as vineErrors } from '@vinejs/vine'
import { test } from '@japa/runner'
import { errors as httpServerErrors } from '@adonisjs/core/http'
import {
  E_ACCOUNT_KIT_THROTTLED,
  E_ACCOUNT_KIT_POST_COMMIT,
  accountErrorResponse,
} from '@kevinjohn/adonisjs-account-kit'
import { errors as admissionErrors } from '@kevinjohn/adonisjs-account-admission'
import HttpExceptionHandler from '#exceptions/handler'
import ProductException from '#exceptions/product_exception'
import { errors as masqueradeErrors } from '@kevinjohn/adonisjs-masquerade'
import IdentityAuthorizationException from '#exceptions/identity_authorization_exception'
import { E_ORIGIN_GUARD_REJECTED } from '@kevinjohn/adonisjs-origin-guard'
import { errors as accessControlErrors } from '@kevinjohn/adonisjs-access-control'
import { errors as limiterErrors, LimiterResponse } from '@adonisjs/limiter'
import {
  PasswordConfirmationRequiredException,
  PasswordConfirmationThrottledException,
} from '@kevinjohn/adonisjs-confirm-action-with-password'
import RecordChangedException from '#exceptions/record_changed_exception'
import PlanningConflictException from '#exceptions/planning_conflict_exception'
import InvariantViolationException from '#exceptions/invariant_violation_exception'
import AccountDeletionCommittedException from '#exceptions/account_deletion_committed_exception'
import CredentialUpdateCommittedException from '#exceptions/credential_update_committed_exception'
import InvalidImportException from '#exceptions/invalid_import_exception'
import MailUnavailableException from '#exceptions/mail_unavailable_exception'
import SignInRequiredException from '#exceptions/sign_in_required_exception'
import {
  answered,
  answerOnPlanning,
  context,
  inProduction,
  serializeErr,
} from '#tests/helpers/unit/error_answers'
import { errorBody } from '#tests/helpers/http_errors'

test.group('product error adapters', () => {
  class SampleRefusal extends ProductException {
    static status = 409
    static code = 'E_SAMPLE_REFUSAL'
    static message = 'The sample was refused.'
  }

  class SampleRevisionRefusal extends SampleRefusal {
    constructor(readonly revision: number) {
      super()
    }

    protected override details() {
      return { revision: this.revision }
    }
  }

  class SampleCommittedFault extends ProductException {
    static status = 503
    static code = 'E_SAMPLE_COMMITTED'
    static message = 'The sample committed, then a follow-up step failed.'

    protected override details() {
      return { committed: true }
    }
  }

  test('maps product, framework and delegated package refusals into one error body', async ({
    assert,
  }) => {
    const cases: Array<[string, () => Promise<{ status: number; body: unknown }>, number, string]> =
      [
        ['ProductException', () => answered(new SampleRefusal()), 409, 'E_SAMPLE_REFUSAL'],
        [
          'IdentityAuthorizationException',
          () => answered(new IdentityAuthorizationException('Invalid membership role.')),
          403,
          'E_IDENTITY_AUTHORIZATION_DENIED',
        ],
        [
          'InvalidImportException',
          () => answered(new InvalidImportException()),
          400,
          'E_INVALID_IMPORT',
        ],
        [
          'MailUnavailableException',
          () => answered(new MailUnavailableException()),
          503,
          'E_MAIL_UNAVAILABLE',
        ],
        [
          'SignInRequiredException',
          () => answered(new SignInRequiredException()),
          401,
          'E_SIGN_IN_REQUIRED',
        ],
        [
          'E_ROUTE_NOT_FOUND',
          () => answered(new httpServerErrors.E_ROUTE_NOT_FOUND(['GET', '/missing'])),
          404,
          'E_NOT_FOUND',
        ],
        [
          'invalid JSON',
          () =>
            answered(Object.assign(new SyntaxError('Unexpected end'), { status: 400, body: '{' })),
          400,
          'E_INVALID_JSON',
        ],
        [
          'non-object JSON',
          () =>
            answered(
              Object.assign(new Error('Invalid JSON, only supports object and array'), {
                status: 422,
              })
            ),
          400,
          'E_INVALID_JSON_SHAPE',
        ],
        [
          'payload too large',
          () =>
            answered(Object.assign(new Error('too large'), { code: 'E_REQUEST_ENTITY_TOO_LARGE' })),
          413,
          'E_PAYLOAD_TOO_LARGE',
        ],
        [
          'unsupported encoding',
          () => answered(Object.assign(new Error('encoding'), { code: 'E_ENCODING_UNSUPPORTED' })),
          415,
          'E_UNSUPPORTED_MEDIA_TYPE',
        ],
        [
          'rate limiter',
          () =>
            answered(
              new limiterErrors.E_TOO_MANY_REQUESTS(
                new LimiterResponse({ limit: 1, remaining: 0, consumed: 2, availableIn: 30 })
              )
            ),
          429,
          'E_TOO_MANY_REQUESTS',
        ],
        [
          'origin guard',
          () => answered(new E_ORIGIN_GUARD_REJECTED()),
          403,
          'E_ORIGIN_GUARD_REJECTED',
        ],
        [
          'access control',
          () => answered(new accessControlErrors.E_ACCESS_CONTROL_RANK_TOO_LOW()),
          403,
          'E_ACCESS_CONTROL_RANK_TOO_LOW',
        ],
        [
          'masquerade',
          () => answered(new masqueradeErrors.E_MASQUERADE_ACTION_BLOCKED('view_only')),
          403,
          'E_MASQUERADE_ACTION_BLOCKED',
        ],
        [
          'password confirmation',
          () => answered(new PasswordConfirmationRequiredException()),
          403,
          'E_PASSWORD_CONFIRMATION_REQUIRED',
        ],
        [
          'password confirmation throttled',
          () => answered(new PasswordConfirmationThrottledException(90)),
          429,
          'E_PASSWORD_CONFIRMATION_THROTTLED',
        ],
      ]

    for (const [name, produce, status, code] of cases) {
      const answer = await produce()
      assert.equal(answer.status, status, name)
      const errors = (answer.body as { errors: Array<{ code: string; message: string }> }).errors
      assert.lengthOf(errors, 1, name)
      assert.equal(errors[0]!.code, code, name)
      assert.isString(errors[0]!.message, name)
    }
  })

  test('passes Account Kit and Account Admission errors through on global and planning adapters', async ({
    assert,
  }) => {
    const decision = { admitted: false, requirements: { invitation: { met: false } } }
    for (const adapter of ['global', 'planning'] as const) {
      for (const error of [new E_ACCOUNT_KIT_THROTTLED(37), new E_ACCOUNT_KIT_POST_COMMIT()]) {
        const { ctx, result } = context(error)
        if (adapter === 'global') await new HttpExceptionHandler().handle(error, ctx)
        else Object.assign(result, await answerOnPlanning(error))
        const expected = accountErrorResponse(error)!
        assert.equal(result.status, expected.status)
        assert.deepEqual(result.headers, {
          ...expected.headers,
          'Content-Type': expected.contentType,
        })
        assert.deepEqual(result.body, expected.body)
      }

      const admission = new admissionErrors.E_ADMISSION_REQUIRED(decision)
      const { ctx, result } = context(admission)
      if (adapter === 'global') await new HttpExceptionHandler().handle(admission, ctx)
      else Object.assign(result, await answerOnPlanning(admission))
      assert.equal(result.status, 403)
      assert.deepEqual(
        result.body,
        errorBody('E_ADMISSION_REQUIRED', admission.message, { decision })
      )
    }
  })

  test('preserves ProductException details, committed flags and planning conflict codes', async ({
    assert,
  }) => {
    const revisionAnswer = await answered(new SampleRevisionRefusal(7))
    assert.deepEqual(revisionAnswer, {
      status: 409,
      body: errorBody('E_SAMPLE_REFUSAL', 'The sample was refused.', { revision: 7 }),
    })

    for (const [error, code] of [
      [new CredentialUpdateCommittedException(), 'E_CREDENTIAL_UPDATE_COMMITTED'],
      [new AccountDeletionCommittedException(), 'E_ACCOUNT_DELETION_COMMITTED'],
    ] as const) {
      const answer = await inProduction(() => answered(error))
      assert.equal(answer.status, 503)
      assert.containsSubset((answer.body as { errors: Array<Record<string, unknown>> }).errors[0], {
        code,
        committed: true,
      })
    }

    const conflict = await answerOnPlanning(new PlanningConflictException('The record is in use.'))
    assert.equal(conflict.status, 409)
    assert.deepEqual(conflict.body, errorBody('E_PLANNING_CONFLICT', 'The record is in use.'))
    const stale = await answerOnPlanning(new RecordChangedException('Reload first.'))
    assert.equal(stale.status, 409)
    assert.deepEqual(stale.body, errorBody('E_STALE_REVISION', 'Reload first.'))
  })

  test('maps Vine validation errors to 422 keeping field and rule', async ({ assert }) => {
    const messages = [{ message: 'Email is required.', field: 'email', rule: 'required' }]
    assert.deepEqual(await answered(new vineErrors.E_VALIDATION_ERROR(messages)), {
      status: 422,
      body: { errors: [{ code: 'E_VALIDATION_ERROR', ...messages[0] }] },
    })
    assert.deepEqual(await answered(new vineErrors.E_VALIDATION_ERROR([])), {
      status: 422,
      body: { errors: [] },
    })
  })

  test('redacts internal faults in production and reports only server faults safely', async ({
    assert,
  }) => {
    for (const error of [
      new InvariantViolationException('SENTINEL_INVARIANT'),
      new accessControlErrors.E_ACCESS_CONTROL_INVALID_INPUT('SENTINEL_DETAIL'),
    ]) {
      const answer = await inProduction(() => answered(error))
      assert.deepEqual(answer, {
        status: 500,
        body: errorBody('E_INTERNAL_SERVER_ERROR', 'Internal server error.'),
      })
    }

    // Refusals below 500 and expected MailUnavailableException are not reported.
    for (const error of [
      new SampleRefusal(),
      new MailUnavailableException(),
      new masqueradeErrors.E_MASQUERADE_NOT_ALLOWED(),
      new httpServerErrors.E_ROUTE_NOT_FOUND(['GET', '/missing']),
    ]) {
      const { ctx, diagnostics } = context(error)
      await new HttpExceptionHandler().report(error, ctx)
      assert.lengthOf(diagnostics, 0)
    }

    // Product server faults keep their body in production and are reported.
    const fault = new SampleCommittedFault()
    const faultRun = context(fault)
    await inProduction(async () => {
      await new HttpExceptionHandler().handle(fault, faultRun.ctx)
      await new HttpExceptionHandler().report(fault, faultRun.ctx)
    })
    assert.equal(faultRun.result.status, 503)
    assert.lengthOf(faultRun.diagnostics, 1)

    // Database constraint errors are logged without leaking SQL or message payloads.
    const dbError = Object.assign(new Error('SENTINEL_SQL_TEXT'), {
      code: 'SQLITE_CONSTRAINT_FOREIGNKEY',
      sql: 'SENTINEL_SQL_TEXT',
    })
    const dbRun = context(dbError)
    await inProduction(async () => {
      await new HttpExceptionHandler().handle(dbError, dbRun.ctx)
      await new HttpExceptionHandler().report(dbError, dbRun.ctx)
    })
    assert.equal(dbRun.result.status, 500)
    assert.lengthOf(dbRun.diagnostics, 1)
    assert.include(serializeErr(dbRun.diagnostics[0]!.fields.err), {
      errorType: 'database_constraint',
      status: 500,
    })
    assert.notInclude(JSON.stringify(dbRun.diagnostics[0]), 'SENTINEL_SQL_TEXT')
  })

  test('falls back without throwing when diagnostic logging fails', async ({ assert }) => {
    const error = new Error('SENTINEL')
    const { ctx } = context(error)
    const fallback: unknown[] = []
    Object.assign(ctx.logger, {
      log() {
        throw new Error('logger down')
      },
      error(fields: unknown, message: string) {
        fallback.push({ fields, message })
      },
    })
    await new HttpExceptionHandler().report(error, ctx)
    assert.deepEqual(fallback, [
      {
        fields: { event: 'http.request.report_failed', errorType: 'logging_failure' },
        message: 'Private diagnostic logger failed',
      },
    ])
  })
})
