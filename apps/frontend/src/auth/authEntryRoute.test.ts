import { describe, expect, it } from 'vitest'
import {
  clearInvitationToken,
  readInvitationToken,
  resolvePublicAuthEntry,
  takeInvitationLink,
} from './authEntryRoute'

describe('publicAuthEntryForPath', () => {
  it.each([
    ['/reset-password', 'password-reset'],
    ['/reset-password/', 'password-reset'],
    ['/Reset-Password', 'password-reset'],
    ['/invitation', 'invitation'],
    ['/invitation/', 'invitation'],
    ['/Invitation', 'invitation'],
    ['/verify-email', 'email-verification'],
    ['/verify-email/token', null],
    ['/join/a-studio', null],
    ['/reset-password/token', null],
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
    expect(readInvitationToken()).toBe('one+two')
    clearInvitationToken()
    expect(readInvitationToken()).toBeUndefined()
  } finally {
    clearInvitationToken()
    window.history.replaceState(state, '', url)
  }
})
