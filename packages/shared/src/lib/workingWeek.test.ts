import { describe, it, expect } from 'vitest'
import type { Resource, Weekday } from '../types/entities.js'
import {
  buildDefaultCompanyWorkingDays,
  countWorkingDays,
  endDateForWorkingDays,
  isWeekday,
  isWeekdaySet,
  isWeekendAware,
  listOrderedWeekdays,
  normalizeCompanyWorkingDays,
  resolveEffectiveWorkingWeek,
} from './workingWeek.js'
import { addDaysISO, countDaysInclusive, getWeekday } from './dateMath.js'

describe('company working days', () => {
  it('defaults to the first five days of the configured week', () => {
    expect(buildDefaultCompanyWorkingDays(1)).toEqual([1, 2, 3, 4, 5])
    expect(buildDefaultCompanyWorkingDays(0)).toEqual([0, 1, 2, 3, 4])
  })

  it("repairs empty and malformed selections to the configured week's default", () => {
    expect(normalizeCompanyWorkingDays([5, 1, 5], 1)).toEqual([1, 5])
    expect(normalizeCompanyWorkingDays([], 1)).toEqual([1, 2, 3, 4, 5])
    expect(normalizeCompanyWorkingDays([], 0)).toEqual([0, 1, 2, 3, 4])
    expect(normalizeCompanyWorkingDays([1, 7], 1)).toEqual([1, 2, 3, 4, 5])
    expect(normalizeCompanyWorkingDays('weekdays', 0)).toEqual([0, 1, 2, 3, 4])
  })

  it.each([-1, 7, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'repairs a selection containing the invalid day %s',
    (invalidDay) => {
      expect(normalizeCompanyWorkingDays([0, invalidDay, 6], 1)).toEqual([1, 2, 3, 4, 5])
      expect(normalizeCompanyWorkingDays([0, invalidDay, 6], 0)).toEqual([0, 1, 2, 3, 4])
    }
  )

  it('accepts both weekday boundaries and returns a deduplicated canonical set', () => {
    expect(normalizeCompanyWorkingDays([6, 0, 3, 6, 0], 1)).toEqual([0, 3, 6])
  })

  it('recognises only whole-number days inside the week', () => {
    expect([0, 3, 6].every(isWeekday)).toBe(true)
    for (const invalid of [
      -1,
      7,
      1.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      '1',
      null,
      undefined,
    ]) {
      expect(isWeekday(invalid)).toBe(false)
    }
  })

  it('recognises a distinct weekday set, empty included, and rejects duplicates or non-arrays', () => {
    expect(isWeekdaySet([])).toBe(true)
    expect(isWeekdaySet([5, 1, 0])).toBe(true)
    expect(isWeekdaySet([1, 1])).toBe(false)
    expect(isWeekdaySet([1, 7])).toBe(false)
    expect(isWeekdaySet('weekdays')).toBe(false)
  })

  it('orders the same saved set from the configured week start', () => {
    expect(listOrderedWeekdays(1)).toEqual([1, 2, 3, 4, 5, 6, 0])
    expect(listOrderedWeekdays(0)).toEqual([0, 1, 2, 3, 4, 5, 6])
  })
})

it('rejects sparse weekday input at both unknown-input boundaries', () => {
  const leading = new Array<number>(2)
  leading[1] = 1
  const middle = new Array<number>(3)
  middle[0] = 1
  middle[2] = 5
  for (const days of [new Array<number>(1), leading, middle]) {
    expect(isWeekdaySet(days)).toBe(false)
    expect(normalizeCompanyWorkingDays(days, 0)).toEqual([0, 1, 2, 3, 4])
  }
})

type WorkingWeekResource = Pick<Resource, 'kind' | 'workingDays'>

const person = (workingDays: Weekday[]): WorkingWeekResource => ({ kind: 'person', workingDays })

describe('effective working week', () => {
  it('intersects company and personal working days', () => {
    expect(resolveEffectiveWorkingWeek(person([1, 2, 4, 5]), [1, 2, 3, 4])).toEqual({
      kind: 'days',
      days: [1, 2, 4],
    })
  })

  it('deduplicates and sorts unsorted inputs', () => {
    expect(resolveEffectiveWorkingWeek(person([5, 2, 2, 1, 4]), [4, 1, 5, 4, 2])).toEqual({
      kind: 'days',
      days: [1, 2, 4, 5],
    })
  })

  it('returns none when two non-empty calendars do not overlap', () => {
    expect(resolveEffectiveWorkingWeek(person([1, 3, 5]), [0, 2, 4, 6])).toEqual({ kind: 'none' })
  })

  it('returns none for an empty company calendar', () => {
    expect(resolveEffectiveWorkingWeek(person([1, 2, 3, 4, 5]), [])).toEqual({ kind: 'none' })
    expect(resolveEffectiveWorkingWeek({ kind: 'external', workingDays: [1, 2, 3] }, [])).toEqual({
      kind: 'none',
    })
  })

  it('uses the complete company calendar for externals regardless of their stored working days', () => {
    expect(
      resolveEffectiveWorkingWeek({ kind: 'external', workingDays: [1, 2] }, [5, 3, 4])
    ).toEqual({
      kind: 'days',
      days: [3, 4, 5],
    })
  })

  it('uses the complete company calendar for placeholders regardless of their stored working days', () => {
    expect(
      resolveEffectiveWorkingWeek({ kind: 'placeholder', workingDays: [1, 3, 5] }, [2, 3, 4, 5])
    ).toEqual({
      kind: 'days',
      days: [2, 3, 4, 5],
    })
  })

  it('does not mutate either input', () => {
    const resourceWorkingDays: Weekday[] = [5, 2, 2, 1]
    const companyWorkingDays: Weekday[] = [4, 2, 5, 4, 1]
    const resource = person(resourceWorkingDays)

    resolveEffectiveWorkingWeek(resource, companyWorkingDays)

    expect(resourceWorkingDays).toEqual([5, 2, 2, 1])
    expect(companyWorkingDays).toEqual([4, 2, 5, 4, 1])
  })
})

describe('isWeekendAware', () => {
  it('is false when workingDays is empty (no boundary at length > 0 to cross)', () => {
    expect(isWeekendAware([], false)).toBe(false)
  })

  it('is false for a full 7-day working week (no boundary at length < 7 to cross)', () => {
    expect(isWeekendAware([0, 1, 2, 3, 4, 5, 6], false)).toBe(false)
  })

  it('is true for a genuine partial week (both boundaries cleared)', () => {
    expect(isWeekendAware([1, 2, 3, 4, 5], false)).toBe(true)
  })

  it('uses distinct weekdays when malformed input repeats a day', () => {
    expect(isWeekendAware([0, 1, 2, 3, 4, 5, 5], false)).toBe(true)
    expect(isWeekendAware([0, 1, 2, 3, 4, 5, 6, 6], false)).toBe(false)
  })
})

describe('countWorkingDays', () => {
  it('returns 0 for a reversed (empty) range regardless of how far reversed', () => {
    expect(countWorkingDays('2026-06-02', '2026-06-01', [1, 2, 3, 4, 5])).toBe(0)
    expect(countWorkingDays('2026-06-10', '2026-06-01', [1, 2, 3, 4, 5])).toBe(0)
  })

  it('matches a date-string scan across starts, spans and working-week patterns', () => {
    const reference = (start: string, end: string, workingDays: Weekday[]): number => {
      const span = countDaysInclusive(start, end)
      let count = 0
      for (let i = 0; i < span; i++) {
        if (workingDays.includes(getWeekday(addDaysISO(start, i)))) count++
      }
      return count
    }
    const patterns: Weekday[][] = [
      [],
      [1, 2, 3, 4, 5],
      [0, 6],
      [1, 3, 5],
      [2],
      [1, 1, 1],
      [0, 1, 2, 3, 4, 5],
      [0, 1, 2, 3, 4, 5, 6],
    ]
    for (let startOffset = 0; startOffset < 7; startOffset++) {
      // The loop covers leap day and every possible start weekday.
      const start = addDaysISO('2024-02-25', startOffset)
      for (const span of [1, 2, 7, 31, 366]) {
        const end = addDaysISO(start, span - 1)
        for (const pattern of patterns) {
          expect(countWorkingDays(start, end, pattern)).toBe(reference(start, end, pattern))
        }
      }
    }
  })
})

describe('endDateForWorkingDays', () => {
  it.each([1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects a non-safe-integer working-day count (%s)',
    (count) => {
      expect(() => endDateForWorkingDays('2026-06-01', count, [1, 2, 3, 4, 5])).toThrow(
        'count must be a safe integer.'
      )
    }
  )

  it.each([{ days: [7] }, { days: [1, 7] }])(
    'fails loudly when the weekday set contains an out-of-range value ($days)',
    ({ days }) => {
      expect(() => endDateForWorkingDays('2026-06-01', 5, days as Weekday[])).toThrow(
        'workingDays must contain only integer weekdays from 0 through 6.'
      )
    }
  )

  it('falls back to the raw calendar span (start itself) when count <= 0', () => {
    expect(endDateForWorkingDays('2026-06-01', 0, [1, 2, 3, 4, 5])).toBe('2026-06-01')
    expect(endDateForWorkingDays('2026-06-01', -3, [1, 2, 3, 4, 5])).toBe('2026-06-01')
  })

  it('falls back to the raw calendar span when workingDays is empty', () => {
    // count=5 -> 5th calendar day at/after start = start + 4.
    expect(endDateForWorkingDays('2026-06-01', 5, [])).toBe('2026-06-05')
  })

  it('uses distinct weekdays rather than array length for duplicate-bearing input', () => {
    expect(endDateForWorkingDays('2026-06-01', 5, [1, 1, 1, 1, 1, 1, 1])).toBe('2026-06-29')
  })

  it('lands on the count-th working day at/after start', () => {
    // 2026-06-01 is a Monday; Mon–Fri working week.
    // A one-day allocation ends on its start date.
    expect(endDateForWorkingDays('2026-06-01', 1, [1, 2, 3, 4, 5])).toBe('2026-06-01')
    // Five working days end on Friday.
    expect(endDateForWorkingDays('2026-06-01', 5, [1, 2, 3, 4, 5])).toBe('2026-06-05')
    // Six working days end on the following Monday.
    expect(endDateForWorkingDays('2026-06-01', 6, [1, 2, 3, 4, 5])).toBe('2026-06-08')
  })
})

describe('endDateForWorkingDays edge cases', () => {
  it('skips forward when start is itself a non-working day', () => {
    // 2026-06-06 is a Saturday; the 1st working day at/after it is Mon 2026-06-08.
    expect(endDateForWorkingDays('2026-06-06', 1, [1, 2, 3, 4, 5])).toBe('2026-06-08')
  })

  it('handles a sparse working week (Mon/Wed/Fri) using DISTINCT weekdays', () => {
    // From Mon 2026-06-01: Mon(1) Wed(3) Fri(5) Mon(8) → the 4th working day is 2026-06-08.
    expect(endDateForWorkingDays('2026-06-01', 4, [1, 3, 5])).toBe('2026-06-08')
    // Degenerate [1,1,1] (length 3, only Mondays): the 3rd Monday from 2026-06-01.
    expect(endDateForWorkingDays('2026-06-01', 3, [1, 1, 1])).toBe('2026-06-15')
  })

  it('matches a brute-force day-scan across a matrix of starts/patterns/counts', () => {
    // Compare the closed form with an independent day-by-day oracle across starts and workweek shapes.
    const reference = (start: string, count: number, workingDays: Weekday[]): string => {
      const distinctWorkingDays = new Set(workingDays)
      if (count <= 0 || distinctWorkingDays.size === 0 || distinctWorkingDays.size >= 7) {
        return addDaysISO(start, Math.max(0, count - 1))
      }
      const maxScan = count * 7 + 7
      let found = 0
      for (let i = 0; i < maxScan; i++) {
        const day = addDaysISO(start, i)
        if (distinctWorkingDays.has(getWeekday(day))) {
          found++
          if (found === count) return day
        }
      }
      return addDaysISO(start, maxScan - 1)
    }
    const patterns: Weekday[][] = [
      [1, 2, 3, 4, 5],
      [0, 6],
      [1, 3, 5],
      [2],
      // Repeated weekdays count only once.
      [1, 1, 1],
      // This pattern includes every day except Saturday.
      [0, 1, 2, 3, 4, 5],
    ]
    for (let s = 0; s < 7; s++) {
      const start = addDaysISO('2026-06-01', s)
      for (const pattern of patterns) {
        for (let count = 1; count <= 40; count++) {
          expect(endDateForWorkingDays(start, count, pattern)).toBe(
            reference(start, count, pattern)
          )
        }
      }
    }
  })
})
