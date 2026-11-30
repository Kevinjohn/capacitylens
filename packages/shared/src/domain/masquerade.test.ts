import { describe, expect, it } from 'vitest'
import { MASQUERADE_ERROR_CODES } from './masquerade.js'

describe('masquerade contracts', () => {
  it('keeps the public error codes stable', () => {
    expect(MASQUERADE_ERROR_CODES).toEqual({
      active: 'E_MASQUERADE_ALREADY_ACTIVE',
      readOnly: 'E_MASQUERADE_ACTION_BLOCKED',
      ended: 'E_MASQUERADE_ENDED',
      contextRequired: 'E_MASQUERADE_CONTEXT_REQUIRED',
      contextChanged: 'E_MASQUERADE_CONTEXT_CHANGED',
    })
  })
})
