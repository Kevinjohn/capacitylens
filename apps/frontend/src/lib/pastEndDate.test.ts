import { describe, expect, it } from 'vitest'
import { isEndDateInPast, shouldConfirmPastEndDate } from './pastEndDate'

describe('isEndDateInPast', () => {
  it('returns true only when a valid date falls strictly before today', () => {
    expect(isEndDateInPast('2026-05-31', '2026-06-01')).toBe(true)
    expect(isEndDateInPast('2026-06-01', '2026-06-01')).toBe(false)
    expect(isEndDateInPast('2026-06-02', '2026-06-01')).toBe(false)
  })

  it('returns false for missing or invalid dates', () => {
    expect(isEndDateInPast('', '2026-06-01')).toBe(false)
    expect(isEndDateInPast(undefined, '2026-06-01')).toBe(false)
    expect(isEndDateInPast('2026-02-30', '2026-06-01')).toBe(false)
    expect(isEndDateInPast('2026-05-31', null)).toBe(false)
  })
})

describe('shouldConfirmPastEndDate', () => {
  it('confirms new records and changed end dates in the past, but not unchanged past end dates', () => {
    expect(shouldConfirmPastEndDate({ endDate: '2026-05-31', today: '2026-06-01' })).toBe(true)
    expect(
      shouldConfirmPastEndDate({
        endDate: '2026-05-31',
        previousEndDate: '2026-06-15',
        today: '2026-06-01',
      })
    ).toBe(true)
    expect(
      shouldConfirmPastEndDate({
        endDate: '2026-05-20',
        previousEndDate: '2026-05-31',
        today: '2026-06-01',
      })
    ).toBe(true)
    expect(
      shouldConfirmPastEndDate({
        endDate: '2026-05-31',
        previousEndDate: '2026-05-31',
        today: '2026-06-01',
      })
    ).toBe(false)
  })
})
