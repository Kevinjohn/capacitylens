import { describe, expect, it } from 'vitest'
import { ROLES } from '@capacitylens/shared/account/types'
import { resolveDiagnosticsAccessDecision } from './useDiagnosticsAccessDecision'

const STATUSES = ['not-applicable', 'pending', 'resolved', 'unavailable'] as const

describe('resolveDiagnosticsAccessDecision', () => {
  it.each(ROLES)('allows a resolved %s only when Owner or Admin', (role) => {
    const expected = role === 'owner' || role === 'admin' ? 'allowed' : 'denied'
    expect(resolveDiagnosticsAccessDecision({ role, status: 'resolved' })).toBe(expected)
  })

  it.each(STATUSES)('waits only while the permission check is pending (%s)', (status) => {
    for (const role of [...ROLES, null]) {
      const expected = status === 'pending' ? 'pending' : status === 'resolved' ? null : 'denied'
      if (expected === null) continue
      expect(resolveDiagnosticsAccessDecision({ role, status })).toBe(expected)
    }
  })

  it('denies a resolved check without a role', () => {
    expect(resolveDiagnosticsAccessDecision({ role: null, status: 'resolved' })).toBe('denied')
  })
})
