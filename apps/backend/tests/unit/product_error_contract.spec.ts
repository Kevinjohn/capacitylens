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
import {
  answered,
  answerOnPlanning,
  context,
  inProduction,
  routeValidationAnswer,
  serializeErr,
} from '#tests/helpers/unit/error_answers'

const signUp = {
  email: 'diana.prince@themyscira.example',
  password: 'lasso-of-truth-26',
  name: 'Diana',
  headers: {},
}

/** The route parameter and headers `requestData` places beside an invitation sign-up body. */
const invitationRequest = { params: { token: 'invitation-token' }, headers: {} }

/**
 * One row per package or framework error the handler maps, and per route validator sentence, with
 * the status and body it is sent with. A product exception answers for itself; the product
 * exception contract below pins how.
 */
const refusals: Array<[string, () => unknown, number, Record<string, unknown>]> = [
  ...(
    [
      [
        'E_MASQUERADE_CONTEXT_REQUIRED',
        428,
        'Masquerade context is required.',
        'E_MASQUERADE_CONTEXT_REQUIRED',
      ],
      [
        'E_MASQUERADE_CONTEXT_CHANGED',
        409,
        'Masquerade context changed.',
        'E_MASQUERADE_CONTEXT_CHANGED',
      ],
      ['E_MASQUERADE_ACTION_BLOCKED', 403, 'Masquerade is read-only.', 'E_MASQUERADE_READ_ONLY'],
      ['E_MASQUERADE_NOT_ALLOWED', 403, 'This action is not allowed.', 'E_AUTHORIZATION_DENIED'],
      ['E_MASQUERADE_ALREADY_ACTIVE', 409, 'Masquerade is already active.', 'E_MASQUERADE_ACTIVE'],
      ['E_MASQUERADE_UNAUTHENTICATED', 401, 'Sign-in required.', 'E_SIGN_IN_REQUIRED'],
      ['E_MASQUERADE_UNAVAILABLE', 503, 'Masquerade is unavailable.', 'E_MASQUERADE_UNAVAILABLE'],
    ] as const
  ).map(([code, status, error, wire]): [string, () => unknown, number, Record<string, unknown>] => [
    code,
    () =>
      answered(
        code === 'E_MASQUERADE_ACTION_BLOCKED'
          ? new masqueradeErrors.E_MASQUERADE_ACTION_BLOCKED('view_only')
          : new masqueradeErrors[code]()
      ),
    status,
    { error, code: wire },
  ]),
  [
    'E_MASQUERADE_INVALID_INPUT',
    () => answered(new masqueradeErrors.E_MASQUERADE_INVALID_INPUT()),
    422,
    { errors: [{ message: 'Invalid masquerade request.' }] },
  ],
  ...(
    [
      ['E_ACCESS_CONTROL_FORBIDDEN', 403, 'Forbidden.', 'E_FORBIDDEN'],
      ['E_ACCESS_CONTROL_SELF_MANAGEMENT', 403, 'Forbidden.', 'E_FORBIDDEN'],
      ['E_ACCESS_CONTROL_OWNER_PROTECTED', 403, 'Forbidden.', 'E_FORBIDDEN'],
      ['E_ACCESS_CONTROL_RANK_TOO_LOW', 403, 'Forbidden.', 'E_FORBIDDEN'],
      ['E_ACCESS_CONTROL_NOT_A_MEMBER', 404, 'Not a member of this company.', 'E_NOT_FOUND'],
      ['E_ACCESS_CONTROL_USER_NOT_FOUND', 404, 'Not found.', 'E_NOT_FOUND'],
      ['E_ACCESS_CONTROL_SCOPE_NOT_FOUND', 404, 'Company not found.', 'E_NOT_FOUND'],
      ['E_ACCESS_CONTROL_ALREADY_MEMBER', 409, 'Already a member of this company.', 'E_CONFLICT'],
      ['E_ACCESS_CONTROL_LAST_OWNER', 409, 'Transfer ownership first.', 'E_LAST_OWNER'],
      ['E_ACCESS_CONTROL_CONFLICT', 409, 'The company changed. Try again.', 'E_CONFLICT'],
    ] as const
  ).map(([code, status, error, wire]): [string, () => unknown, number, Record<string, unknown>] => [
    code,
    () => answered(new accessControlErrors[code]()),
    status,
    { error, code: wire },
  ]),
  ...[
    PasswordConfirmationRequiredException,
    PasswordConfirmationStaleException,
    PasswordConfirmationForbiddenException,
  ].map((Refusal): [string, () => unknown, number, Record<string, unknown>] => [
    Refusal.name,
    () => answered(new Refusal()),
    403,
    { error: 'Confirm this action again.', code: 'E_PASSWORD_CONFIRMATION_REQUIRED' },
  ]),
  [
    'PasswordConfirmationDeniedException',
    () => answered(new PasswordConfirmationDeniedException()),
    403,
    { error: 'Incorrect password.', code: 'E_PASSWORD_CONFIRMATION_DENIED' },
  ],
  [
    'PasswordConfirmationThrottledException',
    () => answered(new PasswordConfirmationThrottledException(90)),
    429,
    { error: 'Too many attempts. Try again in 2 minutes.' },
  ],
  [
    'InvalidPasswordConfirmationRequestException',
    () => answered(new InvalidPasswordConfirmationRequestException('SENTINEL_REASON')),
    400,
    { error: 'Invalid password confirmation.' },
  ],
  [
    'unsupported field',
    () => routeValidationAnswer(() => signUpValidator.validate({ ...signUp, role: 'owner' })),
    422,
    { errors: [{ message: 'Unsupported field.' }] },
  ],
  [
    'invalid email',
    () => routeValidationAnswer(() => signUpValidator.validate({ ...signUp, email: 'diana' })),
    422,
    { errors: [{ message: 'Invalid email.' }] },
  ],
  [
    'invalid name',
    () => routeValidationAnswer(() => signUpValidator.validate({ ...signUp, name: ' ' })),
    422,
    { errors: [{ message: 'Invalid name.' }] },
  ],
  [
    'invalid password',
    () => routeValidationAnswer(() => signUpValidator.validate({ ...signUp, password: 'short' })),
    422,
    { errors: [{ message: 'Invalid password.' }] },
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
    { errors: [{ message: 'Invalid password.' }] },
  ],
  [
    'invitation sign-up with an unsupported field',
    () =>
      routeValidationAnswer(() =>
        acceptInvitationSignUpValidator.validate({
          ...invitationRequest,
          name: 'Diana Prince',
          password: signUp.password,
          role: 'owner',
        })
      ),
    422,
    { errors: [{ message: 'Unsupported field.' }] },
  ],
  [
    'invitation with an invalid email',
    () =>
      routeValidationAnswer(() =>
        createInvitationValidator.validate({ companyId: 'c', role: 'editor', email: 'diana' })
      ),
    422,
    { errors: [{ message: 'Invalid email.' }] },
  ],
  [
    'invalid token',
    () => routeValidationAnswer(() => inspectResetValidator.validate({ token: 'x'.repeat(513) })),
    422,
    { errors: [{ message: 'Invalid token.' }] },
  ],
  [
    'unsupported content encoding',
    () => answered(Object.assign(new Error('Unsupported Content-Encoding: br'), { status: 415 })),
    415,
    { error: 'Unsupported media type.', code: 'E_UNSUPPORTED_MEDIA_TYPE' },
  ],
  [
    'invalid JSON',
    () => answered(Object.assign(new SyntaxError('Unexpected end'), { status: 400, body: '{' })),
    400,
    { error: 'Request body must be valid JSON.', code: 'E_INVALID_JSON' },
  ],
  [
    'JSON that is not an object or array',
    () =>
      answered(
        Object.assign(new Error('Invalid JSON, only supports object and array'), { status: 422 })
      ),
    400,
    { error: 'Request JSON must be an object or array.', code: 'E_INVALID_JSON_SHAPE' },
  ],
  [
    'E_ROUTE_NOT_FOUND',
    () => answered(new httpServerErrors.E_ROUTE_NOT_FOUND(['GET', '/missing'])),
    404,
    { error: 'Not found.', code: 'E_NOT_FOUND' },
  ],
  [
    'E_REQUEST_ENTITY_TOO_LARGE',
    () => answered(Object.assign(new Error('too large'), { code: 'E_REQUEST_ENTITY_TOO_LARGE' })),
    413,
    { error: 'Request body is too large.', code: 'E_PAYLOAD_TOO_LARGE' },
  ],
  [
    'E_ENCODING_UNSUPPORTED',
    () => answered(Object.assign(new Error('encoding'), { code: 'E_ENCODING_UNSUPPORTED' })),
    415,
    { error: 'Unsupported media type.', code: 'E_UNSUPPORTED_MEDIA_TYPE' },
  ],
  [
    'database constraint',
    () =>
      inProduction(() =>
        answered(Object.assign(new Error('constraint'), { code: 'SQLITE_CONSTRAINT_UNIQUE' }))
      ),
    500,
    { error: 'Internal server error.', code: 'E_INTERNAL_SERVER_ERROR' },
  ],
  [
    'InvariantViolationException',
    () => inProduction(() => answered(new InvariantViolationException('SENTINEL_INVARIANT'))),
    500,
    { error: 'Internal server error.', code: 'E_INTERNAL_SERVER_ERROR' },
  ],
  // The browser branches on these two codes and `committed` to tell a person the change happened.
  [
    'CredentialUpdateCommittedException',
    () => inProduction(() => answered(new CredentialUpdateCommittedException())),
    503,
    {
      error:
        'Your password was changed, but a follow-up step failed. Sign in with the new password.',
      code: 'E_CREDENTIAL_UPDATE_COMMITTED',
      committed: true,
    },
  ],
  [
    'AccountDeletionCommittedException',
    () => inProduction(() => answered(new AccountDeletionCommittedException())),
    503,
    {
      error: 'Your account was deleted, but a follow-up step failed. You are signed out.',
      code: 'E_ACCOUNT_DELETION_COMMITTED',
      committed: true,
    },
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
    { error: 'Rate limit exceeded.' },
  ],
]

test.group('product error adapters', () => {
  /** A product refusal declared as every one in `app/exceptions` is: status, code and sentence. */
  class SampleRefusal extends ProductException {
    static status = 409
    static code = 'E_SAMPLE_REFUSAL'
    static message = 'The sample was refused.'
  }

  /** A refusal whose body carries one more field, as the revision- and count-bearing ones do. */
  class SampleRevisionRefusal extends SampleRefusal {
    constructor(readonly revision: number) {
      super()
    }

    override body() {
      return { ...super.body(), revision: this.revision }
    }
  }

  /** A refusal that states no code. */
  class SampleUncodedRefusal extends ProductException {
    static status = 400
    static message = 'The sample has no code.'
  }

  /** A server fault the product names, as a committed change whose follow-up failed is. */
  class SampleCommittedFault extends ProductException {
    static status = 503
    static code = 'E_SAMPLE_COMMITTED'
    static message = 'The sample committed, then a follow-up step failed.'

    override body() {
      return { ...super.body(), committed: true }
    }
  }

  for (const adapter of ['global', 'planning'] as const) {
    test(`${adapter} preserves kit codes, status, headers and committed metadata`, async ({
      assert,
    }) => {
      for (const error of [new E_ACCOUNT_KIT_THROTTLED(37), new E_ACCOUNT_KIT_POST_COMMIT()]) {
        const { ctx, result } = context(error)
        if (adapter === 'global') await new HttpExceptionHandler().handle(error, ctx)
        else Object.assign(result, await answerOnPlanning(error))
        const expected = accountErrorResponse(error)!
        const [kitError] = expected.body.errors
        assert.equal(result.status, expected.status)
        assert.deepEqual(result.headers, expected.headers)
        assert.deepEqual(result.body, {
          error: kitError!.message,
          code: kitError!.code,
          ...(kitError!.committed ? { committed: true } : {}),
        })
      }
    })
    test(`${adapter} preserves admission decisions`, async ({ assert }) => {
      const decision = { admitted: false, requirements: { invitation: { met: false } } }
      const error = new admissionErrors.E_ADMISSION_REQUIRED(decision)
      const { ctx, result } = context(error)
      if (adapter === 'global') await new HttpExceptionHandler().handle(error, ctx)
      else Object.assign(result, await answerOnPlanning(error))
      assert.equal(result.status, 403)
      assert.properties(result.body as object, ['error', 'code', 'decision'])
      assert.deepEqual((result.body as { decision: unknown }).decision, decision)
      assert.equal((result.body as { code: string }).code, 'E_ADMISSION_REQUIRED')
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
        { status: 409, body: { error: 'The sample was refused.', code: 'E_SAMPLE_REFUSAL' } },
      ],
      [
        () => new SampleRefusal('A sentence the call site passes.'),
        {
          status: 409,
          body: { error: 'A sentence the call site passes.', code: 'E_SAMPLE_REFUSAL' },
        },
      ],
      [
        () => new SampleRevisionRefusal(7),
        {
          status: 409,
          body: { error: 'The sample was refused.', code: 'E_SAMPLE_REFUSAL', revision: 7 },
        },
      ],
      [
        () => new SampleUncodedRefusal(),
        { status: 400, body: { error: 'The sample has no code.' } },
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
      body: {
        error: 'The sample committed, then a follow-up step failed.',
        code: 'E_SAMPLE_COMMITTED',
        committed: true,
      },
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
        body: { error: 'Invalid membership role.', code: 'E_IDENTITY_AUTHORIZATION_DENIED' },
      })
    }
  })
  test('Account Admission refusals keep the answers Account Kit gave them before the split', async ({
    assert,
  }) => {
    const kitHeaders = { 'Vary': 'Accept', 'Cache-Control': 'no-store' }
    for (const [error, expected] of [
      [
        new admissionErrors.E_ADMISSION_FORBIDDEN(),
        { status: 403, body: { error: 'Access denied.', code: 'E_ACCOUNT_KIT_FORBIDDEN' } },
      ],
      [
        new admissionErrors.E_ADMISSION_CONFLICT('invalid_transition', 'Cannot approve.'),
        {
          status: 409,
          body: { error: 'Account request rejected.', code: 'E_ACCOUNT_KIT_ADMISSION_DECISION' },
        },
      ],
      [
        new admissionErrors.E_ADMISSION_POST_COMMIT(),
        {
          status: 500,
          body: {
            error: 'Account operation failed.',
            code: 'E_ACCOUNT_KIT_OPERATION_FAILED',
            committed: true,
          },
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
  test('E_ADMISSION_REQUIRED answers 403 with one sentence and the decision on every route', async ({
    assert,
  }) => {
    const decision = { admitted: false, requirements: { invitation: { met: false } } }
    for (const answer of await answerOnEveryRoute(
      () => new admissionErrors.E_ADMISSION_REQUIRED(decision)
    )) {
      assert.deepEqual(answer, {
        status: 403,
        body: {
          error: 'Your access to this company is waiting on admission.',
          code: 'E_ADMISSION_REQUIRED',
          decision,
        },
      })
    }
  })
  test('a Vine failure without a message takes the framework answer on every route', async ({
    assert,
  }) => {
    for (const answer of await answerOnEveryRoute(() => new vineErrors.E_VALIDATION_ERROR([]))) {
      assert.deepEqual(answer, { status: 422, body: { errors: [] } })
    }
  })
  test('reporting skips every refusal the handler maps below 500', async ({ assert }) => {
    for (const error of [
      new masqueradeErrors.E_MASQUERADE_CONTEXT_CHANGED(),
      new masqueradeErrors.E_MASQUERADE_NOT_ALLOWED(),
      new admissionErrors.E_ADMISSION_REQUIRED({
        admitted: false,
        requirements: { invitation: { met: false } },
      }),
      new admissionErrors.E_ADMISSION_FORBIDDEN(),
      new admissionErrors.E_ADMISSION_CONFLICT('invalid_transition', 'Cannot approve.'),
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
        new admissionErrors.E_ADMISSION_POST_COMMIT(),
        { errorType: 'account_kit_failure', status: 500 },
      ],
      [new masqueradeErrors.E_MASQUERADE_UNAVAILABLE(), { errorType: 'unexpected', status: 503 }],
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
    assert.deepEqual(result.body, {
      error: 'Internal server error.',
      code: 'E_INTERNAL_SERVER_ERROR',
    })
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
  test('Vine validation takes the framework answer: 422 with its errors', async ({ assert }) => {
    const messages = [{ message: 'Email is required.', field: 'email', rule: 'required' }]
    const error = new vineErrors.E_VALIDATION_ERROR(messages)
    const { ctx, result } = context(error)
    await new HttpExceptionHandler().handle(error, ctx)
    assert.equal(result.status, 422)
    assert.deepEqual(result.body, { errors: messages })
  })
  test('planning operation refusals send the status and code their class states', async ({
    assert,
  }) => {
    const conflict = await answerOnPlanning(new PlanningConflictException('The record is in use.'))
    assert.equal(conflict.status, 409)
    assert.deepEqual(conflict.body, {
      error: 'The record is in use.',
      code: 'E_PLANNING_CONFLICT',
    })

    const stale = await answerOnPlanning(new RecordChangedException('Reload first.'))
    assert.equal(stale.status, 409)
    assert.deepEqual(stale.body, { error: 'Reload first.', code: 'E_STALE_REVISION' })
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
      assert.deepEqual(result.body, {
        error: error.message,
        code: stale ? 'E_RESTORATION_CONFIRMATION_STALE' : 'E_RESTORATION_CONFIRMATION_REQUIRED',
        restorableItemCount: 3,
      })
    }
  })
  test('each fixed refusal sentence is sent with one status and code', async ({ assert }) => {
    for (const [name, produce, status, body] of refusals) {
      assert.deepEqual(await produce(), { status, body }, name)
    }
  })
})
