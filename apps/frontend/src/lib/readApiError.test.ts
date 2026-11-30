import { describe, expect, it } from 'vitest'
import { extractApiErrorMessage, readApiErrorCode, readApiError } from './readApiError'

const responseWith = (value: unknown): Response => Response.json(value)

describe('readApiError', () => {
  it('returns only a non-empty string error from an object body', async () => {
    const denied = responseWith({ errors: [{ message: 'Denied.' }] })
    await expect(readApiError(denied)).resolves.toBe('Denied.')
    await expect(readApiError(denied)).resolves.toBe('Denied.')
    await expect(denied.json()).resolves.toEqual({ errors: [{ message: 'Denied.' }] })
    await expect(readApiError(responseWith({ errors: [{ message: '' }] }))).resolves.toBeUndefined()
    await expect(
      readApiError(responseWith({ errors: [{ message: ' \n\t ' }] }))
    ).resolves.toBeUndefined()
    await expect(
      readApiError(responseWith({ errors: [{ message: '  Denied.  ' }] }))
    ).resolves.toBe('Denied.')
    await expect(readApiError(responseWith({ error: 403 }))).resolves.toBeUndefined()
    await expect(readApiError(responseWith({}))).resolves.toBeUndefined()
  })

  it('reads the first message of the framework validation answer', async () => {
    const invalid = responseWith({
      errors: [{ message: ' The email field must be defined ', rule: 'required', field: 'email' }],
    })
    await expect(readApiError(invalid)).resolves.toBe('The email field must be defined')
    await expect(readApiError(responseWith({ errors: [] }))).resolves.toBeUndefined()
    await expect(readApiError(responseWith({ errors: [{ message: 1 }] }))).resolves.toBeUndefined()
  })

  it.each([null, 'Denied.', 42, []])('rejects non-object API bodies: %j', async (body) => {
    await expect(readApiError(responseWith(body))).resolves.toBeUndefined()
  })

  it('shows the sentence a package refusal has always shown, and the server sentence otherwise', () => {
    const body = (code: string, message: string) => ({ errors: [{ code, message }] })
    expect(
      extractApiErrorMessage(
        body('E_ACCESS_CONTROL_RANK_TOO_LOW', 'You cannot manage someone with a higher role.')
      )
    ).toBe('Forbidden.')
    expect(
      extractApiErrorMessage(body('E_ADMISSION_CONFLICT', 'Cannot approve an approved account'))
    ).toBe('Account request rejected.')
    expect(
      extractApiErrorMessage(
        body('E_PASSWORD_CONFIRMATION_THROTTLED', 'Too many attempts. Try again in 2 minutes.')
      )
    ).toBe('Too many attempts. Try again in 2 minutes.')
    expect(extractApiErrorMessage(body('E_STALE_REVISION', 'Reload first.'))).toBe('Reload first.')
    expect(extractApiErrorMessage(body('constructor', 'Kept as sent.'))).toBe('Kept as sent.')
  })

  it('falls back cleanly when JSON parsing fails', async () => {
    const response = new Response('invalid JSON', {
      headers: { 'content-type': 'application/json' },
    })
    await expect(readApiError(response)).resolves.toBeUndefined()
  })

  it('falls back cleanly when the response body was already consumed', async () => {
    const response = responseWith({ errors: [{ message: 'Denied.' }] })
    await response.json()
    await expect(readApiError(response)).resolves.toBeUndefined()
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
