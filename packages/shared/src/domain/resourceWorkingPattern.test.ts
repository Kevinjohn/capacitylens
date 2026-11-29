import { describe, expect, it } from 'vitest'
import { areHalfDaysWithinWorkingDays, isSameWeekdays } from './resourceWorkingPattern.js'

describe('areHalfDaysWithinWorkingDays', () => {
  it('accepts half days that are working days, including none', () => {
    expect(areHalfDaysWithinWorkingDays([1, 2, 3], [2])).toBe(true)
    expect(areHalfDaysWithinWorkingDays([1, 2, 3], [])).toBe(true)
  })

  it('refuses a half day outside the working week', () => {
    expect(areHalfDaysWithinWorkingDays([1, 2, 3], [5])).toBe(false)
  })
})

describe('isSameWeekdays', () => {
  it('compares weekday lists in order', () => {
    expect(isSameWeekdays([1, 2], [1, 2])).toBe(true)
    expect(isSameWeekdays([2, 1], [1, 2])).toBe(false)
    expect(isSameWeekdays([1], [1, 2])).toBe(false)
    expect(isSameWeekdays('1,2', [1, 2])).toBe(false)
  })
})
