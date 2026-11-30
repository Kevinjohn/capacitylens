import { describe, expect, it } from 'vitest'
import { readErrorCode, readErrorMessage, readHttpError } from './httpErrors.js'
import type { ProductHttpErrorBody } from './httpErrors.js'

const body = (entry: unknown) => ({ errors: [entry] })

describe('HTTP error body boundary', () => {
  it('retains committed and admission metadata without trusting malformed values', () => {
    const decision = { admitted: false, requirements: { invitation: { met: false } } }
    expect(
      readHttpError(
        body({ code: 'E_ADMISSION_REQUIRED', message: 'Waiting', decision, committed: true }),
        'Fallback'
      )
    ).toEqual({ code: 'E_ADMISSION_REQUIRED', message: 'Waiting', decision, committed: true })
    expect(
      readHttpError(
        body({ code: 2, message: 1, decision: [], committed: 'true', restorableItemCount: -1 }),
        'Fallback'
      )
    ).toEqual({ message: 'Fallback' })
  })
  it('narrows safe restoration counts and rejects fractional, infinite and string counts', () => {
    for (const count of [0, 3]) {
      expect(
        readHttpError(body({ restorableItemCount: count }), 'Fallback').restorableItemCount
      ).toBe(count)
    }
    for (const count of [-1, 0.5, Infinity, '3', Number.MAX_SAFE_INTEGER + 1]) {
      expect(
        readHttpError(body({ restorableItemCount: count }), 'Fallback').restorableItemCount
      ).toBeUndefined()
    }
  })
  it('reads the first entry of a validation answer', () => {
    const validation = {
      errors: [
        {
          code: 'E_VALIDATION_ERROR',
          message: 'The email field must be defined',
          rule: 'required',
          field: 'email',
        },
        { code: 'E_VALIDATION_ERROR', message: 'The name field must be defined' },
      ],
    }
    expect(readHttpError(validation, 'Fallback')).toEqual({
      code: 'E_VALIDATION_ERROR',
      message: 'The email field must be defined',
    })
    expect(readErrorMessage(validation)).toBe('The email field must be defined')
    expect(readErrorCode(validation)).toBe('E_VALIDATION_ERROR')
    for (const errors of [[], [{ message: 1 }], [null], 'Invalid']) {
      expect(readHttpError({ errors }, 'Fallback')).toEqual({ message: 'Fallback' })
    }
  })
  it('reads nothing from an absent, non-object or retired flat body', () => {
    for (const value of [null, undefined, [], 'error', { error: 'Flat', code: 'E_NOT_FOUND' }]) {
      expect(readHttpError(value, 'Fallback')).toEqual({ message: 'Fallback' })
      expect(readErrorMessage(value)).toBeUndefined()
      expect(readErrorCode(value)).toBeUndefined()
    }
  })
})

// These examples are checked by the shared test TypeScript project, alongside runtime tests.
function productTypeContracts() {
  const registered = {
    errors: [{ code: 'E_EMAIL_IN_USE', message: 'An account already uses this email.' }],
  } satisfies ProductHttpErrorBody
  const unsupported: ProductHttpErrorBody = {
    // @ts-expect-error An arbitrary dependency code cannot be assumed to be a known product code.
    errors: [{ code: 'FUTURE_DEPENDENCY_CODE', message: 'Unknown' }],
  }
  const missingCount: ProductHttpErrorBody = {
    // @ts-expect-error Restoration confirmation requires its operation metadata.
    errors: [{ code: 'E_RESTORATION_CONFIRMATION_REQUIRED', message: 'Confirm' }],
  }
  const misplacedCount: ProductHttpErrorBody = {
    // @ts-expect-error An ordinary refusal has no restoration metadata.
    errors: [{ code: 'E_NO_CHANGE', message: 'Nothing changed', restorableItemCount: 2 }],
  }
  return [registered, unsupported, missingCount, misplacedCount]
}
void productTypeContracts
