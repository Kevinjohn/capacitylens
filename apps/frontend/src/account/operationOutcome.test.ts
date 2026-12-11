import { describe, expect, it } from 'vitest'
import { isUnknownAccountOperationOutcome } from './operationOutcome'

const outcome = (status: number, code?: string) =>
  isUnknownAccountOperationOutcome({ status, code })

describe('account operation outcomes', () => {
  it('classifies server and in-progress refusals as unknown', () => {
    expect(outcome(409, 'E_COMMAND_IN_PROGRESS')).toBe(true)
    expect(outcome(408)).toBe(true)
    expect(outcome(503)).toBe(true)
    expect(outcome(503, 'E_DEPENDENCY_UNAVAILABLE')).toBe(true)
    expect(outcome(503, 'E_MAIL_UNAVAILABLE')).toBe(false)
    expect(outcome(409, 'E_IDEMPOTENCY_CONFLICT')).toBe(false)
  })

  it.each([
    'E_INVITATION_USED',
    'E_CONFLICT',
    'E_AUTHORIZATION_CHANGED',
    'E_IDEMPOTENCY_CONFLICT',
    'E_ACCESS_CONTROL_ALREADY_MEMBER',
    'E_ACCESS_CONTROL_CONFLICT',
    'E_MASQUERADE_CONTEXT_CHANGED',
  ])('classifies the known terminal 409 code %s as final', (code) => {
    expect(outcome(409, code)).toBe(false)
  })

  it('classifies unreadable and unrecognised 409 refusals as unknown', () => {
    // An unreadable body carries no code.
    expect(outcome(409)).toBe(true)
    expect(outcome(409, 'FUTURE_CONFLICT_CODE')).toBe(true)
  })

  it('classifies an ordinary refusal as final', () => {
    expect(outcome(403, 'E_ACCESS_CONTROL_FORBIDDEN')).toBe(false)
    expect(outcome(400)).toBe(false)
  })
})
