import { test } from '@japa/runner'
import {
  E_DUPLICATE_REQUEST_CONFLICT,
  E_INVALID_COMMAND_VALUE,
} from '@kevinjohn/adonisjs-request-deduplication'
import ProductException from '#exceptions/product_exception'
import { AccountOperationService } from '#services/account_operation_service'

const accountOperations = new AccountOperationService()

test('package refusals for an account operation retain the exact HTTP status and body', ({
  assert,
}) => {
  for (const [error, status, body] of [
    [
      new E_INVALID_COMMAND_VALUE(),
      422,
      { errors: [{ code: 'E_VALIDATION_REFUSAL', message: 'Invalid operation payload.' }] },
    ],
    [
      new E_DUPLICATE_REQUEST_CONFLICT(),
      409,
      { errors: [{ code: 'E_IDEMPOTENCY_CONFLICT', message: 'Operation id already used.' }] },
    ],
  ] as const) {
    const mapped = accountOperations.mapAccountOperationError(error)
    assert.instanceOf(mapped, ProductException)
    const refusal = mapped as ProductException
    assert.deepEqual({ status: refusal.status, body: refusal.body() }, { status, body })
  }
  const unexpected = new Error('Database unavailable.')
  assert.strictEqual(accountOperations.mapAccountOperationError(unexpected), unexpected)
})
