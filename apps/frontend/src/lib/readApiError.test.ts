import { describe, expect, it } from 'vitest'
import { extractApiErrorMessage, readApiErrorCode } from './readApiError'

const responseWith = (value: unknown): Response => Response.json(value)

describe('extractApiErrorMessage', () => {
  it('returns only a non-empty string error from an object body', () => {
    expect(extractApiErrorMessage({ errors: [{ message: 'Denied.' }] })).toBe('Denied.')
    expect(extractApiErrorMessage({ errors: [{ message: '' }] })).toBeUndefined()
    expect(extractApiErrorMessage({ errors: [{ message: ' \n\t ' }] })).toBeUndefined()
    expect(extractApiErrorMessage({ errors: [{ message: '  Denied.  ' }] })).toBe('Denied.')
    expect(extractApiErrorMessage({ error: 403 })).toBeUndefined()
    expect(extractApiErrorMessage({})).toBeUndefined()
  })

  it('reads the first message of the framework validation answer', () => {
    const invalid = {
      errors: [{ message: ' The email field must be defined ', rule: 'required', field: 'email' }],
    }
    expect(extractApiErrorMessage(invalid)).toBe('The email field must be defined')
    expect(extractApiErrorMessage({ errors: [] })).toBeUndefined()
    expect(extractApiErrorMessage({ errors: [{ message: 1 }] })).toBeUndefined()
  })

  it.each([null, 'Denied.', 42, []])('rejects non-object API bodies: %j', (body) => {
    expect(extractApiErrorMessage(body)).toBeUndefined()
  })

  it('shows the sentence a package refusal has always shown, and the server sentence otherwise', () => {
    const body = (code: string, message: string) => ({ errors: [{ code, message }] })
    expect(
      extractApiErrorMessage(
        body('E_ACCESS_CONTROL_RANK_TOO_LOW', 'You cannot manage someone with a higher role.')
      )
    ).toBe('Forbidden.')
    for (const code of [
      'E_ADMISSION_CONFLICT',
      'E_ADMISSION_INVALID_TRANSITION',
      'E_ADMISSION_INVITATION_ALREADY_RECORDED',
      'E_ADMISSION_BOOTSTRAP_APPROVAL_CHANGED',
    ]) {
      expect(extractApiErrorMessage(body(code, 'Cannot approve an approved account'))).toBe(
        'Account request rejected.'
      )
    }
    expect(
      extractApiErrorMessage(
        body('E_PASSWORD_CONFIRMATION_THROTTLED', 'Too many attempts. Try again in 2 minutes.')
      )
    ).toBe('Too many attempts. Try again in 2 minutes.')
    expect(extractApiErrorMessage(body('E_STALE_REVISION', 'Reload first.'))).toBe('Reload first.')
    expect(extractApiErrorMessage(body('constructor', 'Kept as sent.'))).toBe('Kept as sent.')
  })
})

describe('peekApiErrorCode', () => {
  it('reads a string code without consuming the response body', async () => {
    const response = responseWith({ errors: [{ code: 'E_STALE_REVISION', message: 'Refused.' }] })

    await expect(readApiErrorCode(response)).resolves.toBe('E_STALE_REVISION')
    await expect(response.json()).resolves.toEqual({
      errors: [{ code: 'E_STALE_REVISION', message: 'Refused.' }],
    })
  })

  it('returns null for an unreadable or consumed response', async () => {
    await expect(
      readApiErrorCode(responseWith({ errors: [{ message: 'Denied.' }] }))
    ).resolves.toBeNull()
    await expect(readApiErrorCode(new Response('invalid JSON'))).resolves.toBeNull()

    const consumed = responseWith({ errors: [{ code: 'E_STALE_REVISION', message: 'Refused.' }] })
    await consumed.json()
    await expect(readApiErrorCode(consumed)).resolves.toBeNull()
  })
})
