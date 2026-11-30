import { describe, expect, it } from 'vitest'
import { resolvePublicAuthEntry, takeInvitationLink } from './authEntryRoute'

describe('publicAuthEntryForPath', () => {
  it.each([
    ['/reset-password/token', 'password-reset'],
    ['/reset-password/token/', 'password-reset'],
    ['/Reset-Password/token', 'password-reset'],
    ['/invitation', 'invitation'],
    ['/invitation/', 'invitation'],
    ['/Invitation', 'invitation'],
    ['/verify-email/token', 'email-verification'],
    ['/verify-email/token/extra', null],
    ['/join/a-studio', null],
    ['/reset-password/', null],
    ['/invitation/token', null],
    ['/invitation/token/extra', null],
    ['/settings', null],
  ] as const)('classifies %s', (pathname, expected) => {
    expect(resolvePublicAuthEntry(pathname)).toBe(expected)
  })
})

it('takes an invitation bearer once and replaces the current history entry', () => {
  const url = window.location.href
  const state: unknown = window.history.state
  try {
    window.history.replaceState({ test: true }, '', '/invitation#token=one%2Btwo')
    expect(takeInvitationLink()).toEqual({ token: 'one+two' })
    expect(window.location.hash).toBe('')
    expect(window.history.state).toEqual({ test: true })
    expect(takeInvitationLink()).toBeUndefined()
  } finally {
    window.history.replaceState(state, '', url)
  }
})
