import { errors as vineErrors } from '@vinejs/vine'
import { test } from '@japa/runner'
import { errors as httpServerErrors } from '@adonisjs/core/http'
import {
  E_ACCOUNT_KIT_THROTTLED,
  E_ACCOUNT_KIT_POST_COMMIT,
  E_ACCOUNT_KIT_CAPABILITY_DISABLED,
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
  PasswordConfirmationStaleException,
  PasswordConfirmationForbiddenException,
  PasswordConfirmationDeniedException,
  PasswordConfirmationThrottledException,
  InvalidPasswordConfirmationRequestException,
} from '@kevinjohn/adonisjs-confirm-action-with-password'
import { signUpValidator } from '#validators/new_account'
import { acceptInvitationSignUpValidator, createInvitationValidator } from '#validators/invitation'
import { inspectResetValidator } from '#validators/password_reset'
import RecordChangedException from '#exceptions/record_changed_exception'
import PlanningConflictException from '#exceptions/planning_conflict_exception'
import InvariantViolationException from '#exceptions/invariant_violation_exception'
import AccountDeletionCommittedException from '#exceptions/account_deletion_committed_exception'
import CredentialUpdateCommittedException from '#exceptions/credential_update_committed_exception'
import RestorationConfirmationRequiredException from '#exceptions/restoration_confirmation_required_exception'
import RestorationConfirmationStaleException from '#exceptions/restoration_confirmation_stale_exception'
import InvalidImportException from '#exceptions/invalid_import_exception'
import MailUnavailableException from '#exceptions/mail_unavailable_exception'
import UnknownInvitationLinkException from '#exceptions/unknown_invitation_link_exception'
import PasswordRecoveryUnavailableException from '#exceptions/password_recovery_unavailable_exception'
import CompanySetupUnavailableException from '#exceptions/company_setup_unavailable_exception'
import SignInRequiredException from '#exceptions/sign_in_required_exception'
import {
  answered,
  answerOnPlanning,
  context,
  inProduction,
  routeValidationAnswer,
  serializeErr,
} from '#tests/helpers/unit/error_answers'
import { errorBody } from '#tests/helpers/http_errors'

const signUp = {
  email: 'diana.prince@themyscira.example',
  name: 'Diana',
  headers: {},
}

/** The password an invitation sign-up chooses. */
const invitationPassword = 'lasso-of-truth-26'

/** The invitation bearer and request headers shared by the sign-up fixtures. */
const invitationRequest = { token: 'invitation-token', headers: {} }

/**
 * One row per package or framework error the handler answers, and per route validator sentence,
 * with the status and body it is sent with. A package that renders the one error body answers with
 * its own code, status and sentence; a product exception answers for itself, and the product
 * exception contract below pins how.
 */
const refusals: Array<[string, () => unknown, number, Record<string, unknown>]> = [
  ...(
    [
      ['E_MASQUERADE_CONTEXT_REQUIRED', 428],
      ['E_MASQUERADE_CONTEXT_CHANGED', 409],
      ['E_MASQUERADE_ACTION_BLOCKED', 403],
      ['E_MASQUERADE_NOT_ALLOWED', 403],
      ['E_MASQUERADE_ALREADY_ACTIVE', 409],
      ['E_MASQUERADE_UNAUTHENTICATED', 401],
      ['E_MASQUERADE_INVALID_INPUT', 422],
      ['E_MASQUERADE_UNAVAILABLE', 503],
    ] as const
  ).map(([code, status]): [string, () => unknown, number, Record<string, unknown>] => {
    const error =
      code === 'E_MASQUERADE_ACTION_BLOCKED'
        ? new masqueradeErrors.E_MASQUERADE_ACTION_BLOCKED('view_only')
        : new masqueradeErrors[code]()
    return [
      code,
      () => answered(error),
      status,
      errorBody(
        code,
        error.message,
        code === 'E_MASQUERADE_ACTION_BLOCKED' ? { blockedBy: 'view_only' } : {}
      ),
    ]
  }),
  ...(
    [
      ['E_ACCESS_CONTROL_FORBIDDEN', 403],
      ['E_ACCESS_CONTROL_SELF_MANAGEMENT', 409],
      ['E_ACCESS_CONTROL_OWNER_PROTECTED', 409],
      ['E_ACCESS_CONTROL_RANK_TOO_LOW', 403],
      ['E_ACCESS_CONTROL_NOT_A_MEMBER', 404],
      ['E_ACCESS_CONTROL_USER_NOT_FOUND', 404],
      ['E_ACCESS_CONTROL_SCOPE_NOT_FOUND', 404],
      ['E_ACCESS_CONTROL_ALREADY_MEMBER', 409],
      ['E_ACCESS_CONTROL_LAST_OWNER', 409],
      ['E_ACCESS_CONTROL_CONFLICT', 409],
    ] as const
  ).map(([code, status]): [string, () => unknown, number, Record<string, unknown>] => {
    const error = new accessControlErrors[code]()
    return [code, () => answered(error), status, errorBody(code, error.message)]
  }),
  // Product callers check their input first, so these report a programming fault.
  ...(
    [
      'E_ACCESS_CONTROL_UNKNOWN_ROLE',
      'E_ACCESS_CONTROL_INVALID_INPUT',
      'E_ACCESS_CONTROL_INVALID_CONFIG',
      'E_ACCESS_CONTROL_OWNER_DISABLED',
      'E_ACCESS_CONTROL_SCOPE_NOT_EMPTY',
    ] as const
  ).map((code): [string, () => unknown, number, Record<string, unknown>] => [
    code,
    () => inProduction(() => answered(new accessControlErrors[code]('SENTINEL_DETAIL'))),
    500,
    errorBody('E_INTERNAL_SERVER_ERROR', 'Internal server error.'),
  ]),
  ...[
    PasswordConfirmationRequiredException,
    PasswordConfirmationStaleException,
    PasswordConfirmationForbiddenException,
    PasswordConfirmationDeniedException,
  ].map((Refusal): [string, () => unknown, number, Record<string, unknown>] => {
    const error = new Refusal()
    return [Refusal.name, () => answered(error), 403, errorBody(error.code!, error.message)]
  }),
  [
    'PasswordConfirmationThrottledException',
    () => answered(new PasswordConfirmationThrottledException(90)),
    429,
    errorBody('E_PASSWORD_CONFIRMATION_THROTTLED', 'Too many attempts. Try again in 2 minutes.'),
  ],
  [
    'InvalidPasswordConfirmationRequestException',
    () => answered(new InvalidPasswordConfirmationRequestException('SENTINEL_REASON')),
    400,
    errorBody('E_PASSWORD_CONFIRMATION_INVALID_REQUEST', 'Invalid password confirmation.'),
  ],
  [
    'E_ORIGIN_GUARD_REJECTED',
    () => answered(new E_ORIGIN_GUARD_REJECTED()),
    403,
    errorBody('E_ORIGIN_GUARD_REJECTED', 'Cross-site request rejected.'),
  ],
  // The refusals controllers and middleware raise where they once answered inline.
  ...(
    [
      [new InvalidImportException(), 400, 'E_INVALID_IMPORT', 'Invalid beta import request.'],
      [
        new MailUnavailableException(),
        503,
        'E_MAIL_UNAVAILABLE',
        'Email delivery is not configured. Ask your administrator.',
      ],
      [
        new UnknownInvitationLinkException(),
        404,
        'E_INVALID_TOKEN',
        'This link is invalid or expired.',
      ],
      [
        new PasswordRecoveryUnavailableException(),
        404,
        'E_PASSWORD_RECOVERY_UNAVAILABLE',
        'Password recovery is unavailable.',
      ],
      [
        new CompanySetupUnavailableException(),
        409,
        'E_COMPANY_SETUP_UNAVAILABLE',
        'First company setup is unavailable for this installation.',
      ],
      [new SignInRequiredException(), 401, 'E_SIGN_IN_REQUIRED', 'Sign-in required.'],
    ] as const
  ).map(
    ([error, status, code, message]): [string, () => unknown, number, Record<string, unknown>] => [
      error.constructor.name,
      () => answered(error),
      status,
      errorBody(code, message),
    ]
  ),
  [
    'unsupported field',
    () => routeValidationAnswer(() => signUpValidator.validate({ ...signUp, role: 'owner' })),
    422,
    errorBody('E_VALIDATION_ERROR', 'Unsupported field.'),
  ],
  [
    'invalid email',
    () => routeValidationAnswer(() => signUpValidator.validate({ ...signUp, email: 'diana' })),
    422,
    errorBody('E_VALIDATION_ERROR', 'Invalid email.'),
  ],
  [
    'invalid name',
    () => routeValidationAnswer(() => signUpValidator.validate({ ...signUp, name: ' ' })),
    422,
    errorBody('E_VALIDATION_ERROR', 'Invalid name.'),
  ],
  [
    'a password, which open sign-up never takes',
    () =>
      routeValidationAnswer(() =>
        signUpValidator.validate({ ...signUp, password: invitationPassword })
      ),
    422,
    errorBody('E_VALIDATION_ERROR', 'Unsupported field.'),
  ],
  // Invitation sign-up and invitation creation read the same sentences as sign-up.
  [
    'invitation sign-up with a short password',
    () =>
      routeValidationAnswer(() =>
        acceptInvitationSignUpValidator.validate({
          ...invitationRequest,
          name: 'Diana Prince',
          password: 'short',
        })
      ),
    422,
    errorBody('E_VALIDATION_ERROR', 'Invalid password.'),
  ],
  [
    'invitation sign-up with an unsupported field',
    () =>
      routeValidationAnswer(() =>
        acceptInvitationSignUpValidator.validate({
          ...invitationRequest,
          name: 'Diana Prince',
          password: invitationPassword,
          role: 'owner',
        })
      ),
    422,
    errorBody('E_VALIDATION_ERROR', 'Unsupported field.'),
  ],
  [
    'invitation with an invalid email',
    () =>
      routeValidationAnswer(() =>
        createInvitationValidator.validate({ companyId: 'c', role: 'editor', email: 'diana' })
      ),
    422,
    errorBody('E_VALIDATION_ERROR', 'Invalid email.'),
  ],
  [
    'invalid token',
    () => routeValidationAnswer(() => inspectResetValidator.validate({ token: 'x'.repeat(513) })),
    422,
    errorBody('E_VALIDATION_ERROR', 'Invalid token.'),
  ],
  [
    'unsupported content encoding',
    () => answered(Object.assign(new Error('Unsupported Content-Encoding: br'), { status: 415 })),
    415,
    errorBody('E_UNSUPPORTED_MEDIA_TYPE', 'Unsupported media type.'),
  ],
  [
    'invalid JSON',
    () => answered(Object.assign(new SyntaxError('Unexpected end'), { status: 400, body: '{' })),
    400,
    errorBody('E_INVALID_JSON', 'Request body must be valid JSON.'),
  ],
  [
    'JSON that is not an object or array',
    () =>
      answered(
        Object.assign(new Error('Invalid JSON, only supports object and array'), { status: 422 })
      ),
    400,
    errorBody('E_INVALID_JSON_SHAPE', 'Request JSON must be an object or array.'),
  ],
  [
    'E_ROUTE_NOT_FOUND',
    () => answered(new httpServerErrors.E_ROUTE_NOT_FOUND(['GET', '/missing'])),
    404,
    errorBody('E_NOT_FOUND', 'Not found.'),
  ],
  [
    'E_REQUEST_ENTITY_TOO_LARGE',
    () => answered(Object.assign(new Error('too large'), { code: 'E_REQUEST_ENTITY_TOO_LARGE' })),
    413,
    errorBody('E_PAYLOAD_TOO_LARGE', 'Request body is too large.'),
  ],
  [
    'E_ENCODING_UNSUPPORTED',
    () => answered(Object.assign(new Error('encoding'), { code: 'E_ENCODING_UNSUPPORTED' })),
    415,
    errorBody('E_UNSUPPORTED_MEDIA_TYPE', 'Unsupported media type.'),
  ],
  [
    'database constraint',
    () =>
      inProduction(() =>
        answered(Object.assign(new Error('constraint'), { code: 'SQLITE_CONSTRAINT_UNIQUE' }))
      ),
    500,
    errorBody('E_INTERNAL_SERVER_ERROR', 'Internal server error.'),
  ],
  [
    'InvariantViolationException',
    () => inProduction(() => answered(new InvariantViolationException('SENTINEL_INVARIANT'))),
    500,
    errorBody('E_INTERNAL_SERVER_ERROR', 'Internal server error.'),
  ],
  // The browser branches on these two codes and `committed` to tell a person the change happened.
  [
    'CredentialUpdateCommittedException',
    () => inProduction(() => answered(new CredentialUpdateCommittedException())),
    503,
    errorBody(
      'E_CREDENTIAL_UPDATE_COMMITTED',
      'Your password was changed, but a follow-up step failed. Sign in with the new password.',
      { committed: true }
    ),
  ],
  [
    'AccountDeletionCommittedException',
    () => inProduction(() => answered(new AccountDeletionCommittedException())),
    503,
    errorBody(
      'E_ACCOUNT_DELETION_COMMITTED',
      'Your account was deleted, but a follow-up step failed. You are signed out.',
      { committed: true }
    ),
  ],
  [
    'E_TOO_MANY_REQUESTS',
    () =>
      answered(
        new limiterErrors.E_TOO_MANY_REQUESTS(
          new LimiterResponse({ limit: 1, remaining: 0, consumed: 2, availableIn: 30 })
        )
      ),
    429,
    errorBody('E_TOO_MANY_REQUESTS', 'Too many requests'),
  ],
]

test.group('product error adapters', () => {
  /** A product refusal declared as every one in `app/exceptions` is: status, code and sentence. */
  class SampleRefusal extends ProductException {
    static status = 409
    static code = 'E_SAMPLE_REFUSAL'
    static message = 'The sample was refused.'
  }

  /** A refusal whose entry carries one more field, as the revision- and count-bearing ones do. */
  class SampleRevisionRefusal extends SampleRefusal {
    constructor(readonly revision: number) {
      super()
    }

    protected override details() {
      return { revision: this.revision }
    }
  }

  /** A server fault the product names, as a committed change whose follow-up failed is. */
  class SampleCommittedFault extends ProductException {
    static status = 503
    static code = 'E_SAMPLE_COMMITTED'
    static message = 'The sample committed, then a follow-up step failed.'

    protected override details() {
      return { committed: true }
    }
  }

  test('a product, a package and a validation error each answer exactly one code and message', async ({
    assert,
  }) => {
    for (const [error, status, code, message] of [
      [new SampleRefusal(), 409, 'E_SAMPLE_REFUSAL', 'The sample was refused.'],
      [
        new accessControlErrors.E_ACCESS_CONTROL_RANK_TOO_LOW(),
        403,
        'E_ACCESS_CONTROL_RANK_TOO_LOW',
        'You cannot manage someone with a higher role.',
      ],
      [
        new vineErrors.E_VALIDATION_ERROR([{ message: 'Invalid email.' }]),
        422,
        'E_VALIDATION_ERROR',
        'Invalid email.',
      ],
    ] as const) {
      assert.deepEqual(await answered(error), { status, body: { errors: [{ code, message }] } })
    }
  })

  for (const adapter of ['global', 'planning'] as const) {
    test(`${adapter} lets Account Kit answer with its codes, status, headers and committed metadata`, async ({
      assert,
    }) => {
      for (const error of [
        new E_ACCOUNT_KIT_THROTTLED(37),
        new E_ACCOUNT_KIT_POST_COMMIT(),
        new E_ACCOUNT_KIT_CAPABILITY_DISABLED(),
      ]) {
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
    })
    test(`${adapter} preserves admission decisions`, async ({ assert }) => {
      const decision = { admitted: false, requirements: { invitation: { met: false } } }
      const error = new admissionErrors.E_ADMISSION_REQUIRED(decision)
      const { ctx, result } = context(error)
      if (adapter === 'global') await new HttpExceptionHandler().handle(error, ctx)
      else Object.assign(result, await answerOnPlanning(error))
      assert.equal(result.status, 403)
      assert.deepEqual(result.body, errorBody('E_ADMISSION_REQUIRED', error.message, { decision }))
    })
  }
  const routeNames = [
    'api.companies.index',
    'api.planning.show',
    'api.member_resource_link.update',
    'api.company_export.show',
  ]
  /** Answers `error` on every route name and returns the one status and body they share. */
  async function answerOnEveryRoute(error: () => unknown) {
    const answers = []
    for (const name of routeNames) {
      const thrown = error()
      const { ctx, result } = context(thrown, name)
      await new HttpExceptionHandler().handle(thrown, ctx)
      answers.push({ status: result.status, body: result.body })
    }
    return answers
  }
  test('a product exception answers with its own status, code, sentence and fields on every route', async ({
    assert,
  }) => {
    const cases: Array<[() => ProductException, { status: number; body: unknown }]> = [
      [
        () => new SampleRefusal(),
        { status: 409, body: errorBody('E_SAMPLE_REFUSAL', 'The sample was refused.') },
      ],
      [
        () => new SampleRefusal('A sentence the call site passes.'),
        { status: 409, body: errorBody('E_SAMPLE_REFUSAL', 'A sentence the call site passes.') },
      ],
      [
        () => new SampleRevisionRefusal(7),
        {
          status: 409,
          body: errorBody('E_SAMPLE_REFUSAL', 'The sample was refused.', { revision: 7 }),
        },
      ],
    ]
    for (const [error, expected] of cases) {
      for (const answer of await answerOnEveryRoute(error)) assert.deepEqual(answer, expected)
      const planning = await answerOnPlanning(error())
      assert.deepEqual({ status: planning.status, body: planning.body }, expected)
    }
  })
  test('a product server fault answers with its own body in production and is reported', async ({
    assert,
  }) => {
    const error = new SampleCommittedFault()
    const { ctx, result, diagnostics } = context(error)
    await inProduction(async () => {
      await new HttpExceptionHandler().handle(error, ctx)
      await new HttpExceptionHandler().report(error, ctx)
    })
    assert.deepEqual(result, {
      status: 503,
      body: errorBody('E_SAMPLE_COMMITTED', 'The sample committed, then a follow-up step failed.', {
        committed: true,
      }),
      headers: {},
    })
    assert.lengthOf(diagnostics, 1)
  })
  test('IdentityAuthorizationException answers 403 with its own message and code on every route', async ({
    assert,
  }) => {
    for (const answer of await answerOnEveryRoute(
      () => new IdentityAuthorizationException('Invalid membership role.')
    )) {
      assert.deepEqual(answer, {
        status: 403,
        body: errorBody('E_IDENTITY_AUTHORIZATION_DENIED', 'Invalid membership role.'),
      })
    }
  })
  test('Account Admission refusals answer with their own status and code and the Kit headers', async ({
    assert,
  }) => {
    const kitHeaders = { 'Vary': 'Accept', 'Cache-Control': 'no-store' }
    for (const [error, expected] of [
      [
        new admissionErrors.E_ADMISSION_FORBIDDEN(),
        { status: 403, body: errorBody('E_ADMISSION_FORBIDDEN', 'Access denied') },
      ],
      [
        new admissionErrors.E_ADMISSION_CONFLICT('invalid_transition', 'Cannot approve.'),
        { status: 409, body: errorBody('E_ADMISSION_CONFLICT', 'Cannot approve.') },
      ],
      [
        new admissionErrors.E_ADMISSION_INVALID_TRANSITION('Cannot approve.'),
        { status: 409, body: errorBody('E_ADMISSION_INVALID_TRANSITION', 'Cannot approve.') },
      ],
      [
        new admissionErrors.E_ADMISSION_POST_COMMIT({
          kind: 'observer',
          observer: new Error('mail unavailable'),
          notification: { type: 'admission.requested', userId: 1, operationId: 'operation' },
        }),
        {
          status: 500,
          body: errorBody(
            'E_ADMISSION_POST_COMMIT',
            'Admission change committed but a follow-up failed',
            { committed: true }
          ),
        },
      ],
    ] as const) {
      const { ctx, result } = context(error)
      await new HttpExceptionHandler().handle(error, ctx)
      assert.deepEqual(
        { status: result.status, headers: result.headers, body: result.body },
        { ...expected, headers: kitHeaders },
        error.code
      )
    }
  })
  test('E_ADMISSION_REQUIRED answers 403 with its sentence and the decision on every route', async ({
    assert,
  }) => {
    const decision = { admitted: false, requirements: { invitation: { met: false } } }
    for (const answer of await answerOnEveryRoute(
      () => new admissionErrors.E_ADMISSION_REQUIRED(decision)
    )) {
      assert.deepEqual(answer, {
        status: 403,
        body: errorBody('E_ADMISSION_REQUIRED', 'Admission is required', { decision }),
      })
    }
  })
  test('a Vine failure without a message answers an empty errors list on every route', async ({
    assert,
  }) => {
    for (const answer of await answerOnEveryRoute(() => new vineErrors.E_VALIDATION_ERROR([]))) {
      assert.deepEqual(answer, { status: 422, body: { errors: [] } })
    }
  })
  test('reporting skips every refusal the handler answers below 500', async ({ assert }) => {
    for (const error of [
      new masqueradeErrors.E_MASQUERADE_CONTEXT_CHANGED(),
      new masqueradeErrors.E_MASQUERADE_NOT_ALLOWED(),
      new accessControlErrors.E_ACCESS_CONTROL_RANK_TOO_LOW(),
      new admissionErrors.E_ADMISSION_REQUIRED({
        admitted: false,
        requirements: { invitation: { met: false } },
      }),
      new admissionErrors.E_ADMISSION_FORBIDDEN(),
      new admissionErrors.E_ADMISSION_CONFLICT('invalid_transition', 'Cannot approve.'),
      new E_ORIGIN_GUARD_REJECTED(),
      new IdentityAuthorizationException('Invalid membership role.'),
      new SampleRefusal(),
      new httpServerErrors.E_ROUTE_NOT_FOUND(['GET', '/missing']),
    ]) {
      const { ctx, diagnostics } = context(error)
      await new HttpExceptionHandler().report(error, ctx)
      assert.lengthOf(diagnostics, 0, String((error as { code?: string }).code))
    }
    const unexpected = context(new Error('SENTINEL'))
    await new HttpExceptionHandler().report(new Error('SENTINEL'), unexpected.ctx)
    assert.lengthOf(unexpected.diagnostics, 1)
    assert.include(serializeErr(unexpected.diagnostics[0]!.fields.err), {
      errorType: 'unexpected',
      status: 500,
    })
  })
  test('an unconfigured mail server is an expected 503 that is not reported', async ({
    assert,
  }) => {
    const error = new MailUnavailableException()
    const { ctx, diagnostics } = context(error)
    await new HttpExceptionHandler().report(error, ctx)
    assert.lengthOf(diagnostics, 0)
  })
  test('a failed report falls back to one fixed logger line and never throws', async ({
    assert,
  }) => {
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
    Object.assign(ctx.logger, {
      error() {
        throw new Error('fallback down')
      },
    })
    await new HttpExceptionHandler().report(error, ctx)
  })
  test('a package server fault is logged under its own category and status', async ({ assert }) => {
    for (const [error, expected] of [
      [new E_ACCOUNT_KIT_POST_COMMIT(), { errorType: 'account_kit_failure', status: 500 }],
      [
        new admissionErrors.E_ADMISSION_POST_COMMIT({
          kind: 'observer',
          observer: new Error('mail unavailable'),
          notification: { type: 'admission.requested', userId: 1, operationId: 'operation' },
        }),
        { errorType: 'account_kit_failure', status: 500 },
      ],
      [new masqueradeErrors.E_MASQUERADE_UNAVAILABLE(), { errorType: 'unexpected', status: 503 }],
      [
        new accessControlErrors.E_ACCESS_CONTROL_INVALID_INPUT('SENTINEL_DETAIL'),
        { errorType: 'unexpected', status: 500 },
      ],
    ] as const) {
      const { ctx, diagnostics } = context(error)
      await new HttpExceptionHandler().report(error, ctx)
      assert.lengthOf(diagnostics, 1)
      assert.include(serializeErr(diagnostics[0]!.fields.err), expected)
    }
  })
  test('a constraint failure is a server fault: 500 answered and logged', async ({ assert }) => {
    const error = Object.assign(new Error('SENTINEL_SQL_TEXT SENTINEL_PAYLOAD'), {
      code: 'SQLITE_CONSTRAINT_FOREIGNKEY',
      sql: 'SENTINEL_SQL_TEXT',
      payload: 'SENTINEL_PAYLOAD',
    })
    const { ctx, result, diagnostics } = context(error)
    await inProduction(async () => {
      await new HttpExceptionHandler().handle(error, ctx)
      await new HttpExceptionHandler().report(error, ctx)
    })
    assert.equal(result.status, 500)
    assert.deepEqual(result.body, errorBody('E_INTERNAL_SERVER_ERROR', 'Internal server error.'))
    assert.lengthOf(diagnostics, 1)
    const { err, ...fields } = diagnostics[0]!.fields
    assert.deepEqual(fields, {
      event: 'http.request.error',
      method: 'POST',
      path: '/api/v1/companies/:companyId/resources',
    })
    assert.include(serializeErr(err), { errorType: 'database_constraint', status: 500 })
    const serialized = JSON.stringify([diagnostics[0]!.message, fields, serializeErr(err)])
    assert.notInclude(serialized, 'SENTINEL_SQL_TEXT')
    assert.notInclude(serialized, 'SENTINEL_PAYLOAD')
    assert.notInclude(serialized, error.message)
  })
  test('Vine validation answers 422 with each message as an entry that keeps its field and rule', async ({
    assert,
  }) => {
    const messages = [{ message: 'Email is required.', field: 'email', rule: 'required' }]
    const error = new vineErrors.E_VALIDATION_ERROR(messages)
    const { ctx, result } = context(error)
    await new HttpExceptionHandler().handle(error, ctx)
    assert.equal(result.status, 422)
    assert.deepEqual(result.body, {
      errors: [{ code: 'E_VALIDATION_ERROR', ...messages[0] }],
    })
  })
  test('planning operation refusals send the status and code their class states', async ({
    assert,
  }) => {
    const conflict = await answerOnPlanning(new PlanningConflictException('The record is in use.'))
    assert.equal(conflict.status, 409)
    assert.deepEqual(conflict.body, errorBody('E_PLANNING_CONFLICT', 'The record is in use.'))

    const stale = await answerOnPlanning(new RecordChangedException('Reload first.'))
    assert.equal(stale.status, 409)
    assert.deepEqual(stale.body, errorBody('E_STALE_REVISION', 'Reload first.'))
  })
  test('planning restoration failures retain both typed count-bearing variants', async ({
    assert,
  }) => {
    for (const stale of [false, true]) {
      const error = stale
        ? new RestorationConfirmationStaleException(3)
        : new RestorationConfirmationRequiredException(3)
      const result = await answerOnPlanning(error)
      assert.equal(result.status, 409)
      assert.deepEqual(
        result.body,
        errorBody(
          stale ? 'E_RESTORATION_CONFIRMATION_STALE' : 'E_RESTORATION_CONFIRMATION_REQUIRED',
          error.message,
          { restorableItemCount: 3 }
        )
      )
    }
  })
  test('each fixed refusal sentence is sent with one status and code', async ({ assert }) => {
    for (const [name, produce, status, body] of refusals) {
      assert.deepEqual(await produce(), { status, body }, name)
    }
  })
})
