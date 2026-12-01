import { describe, it, expect } from 'vitest'
import {
  addDaysISO,
  calculateDayIndex,
  countDaysInclusive,
  listDaysISO,
  isWithin,
  MAX_MATERIALISED_DAYS,
  parseDate,
  hasRangeOverlap,
  startOfWeekISO,
  formatISODate,
  getWeekday,
} from './dateMath.js'

describe('dateMath', () => {
  it('dayIndex counts whole calendar days from the origin', () => {
    expect(calculateDayIndex('2026-05-29', '2026-05-29')).toBe(0)
    expect(calculateDayIndex('2026-05-30', '2026-05-29')).toBe(1)
    expect(calculateDayIndex('2026-05-28', '2026-05-29')).toBe(-1)
    expect(calculateDayIndex('2026-06-05', '2026-05-29')).toBe(7)
  })

  it('addDaysISO adds and subtracts across month/year boundaries', () => {
    expect(addDaysISO('2026-05-29', 1)).toBe('2026-05-30')
    expect(addDaysISO('2026-05-29', -1)).toBe('2026-05-28')
    expect(addDaysISO('2026-05-31', 1)).toBe('2026-06-01')
    expect(addDaysISO('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('countDaysInclusive treats both ends inclusively', () => {
    expect(countDaysInclusive('2026-05-29', '2026-05-29')).toBe(1)
    expect(countDaysInclusive('2026-05-29', '2026-05-30')).toBe(2)
    expect(countDaysInclusive('2026-05-29', '2026-06-04')).toBe(7)
  })

  it('is immune to spring-forward DST (no off-by-one across the boundary)', () => {
    // US DST 2026 spring-forward is 2026-03-08.
    expect(calculateDayIndex('2026-03-09', '2026-03-07')).toBe(2)
    expect(countDaysInclusive('2026-03-07', '2026-03-09')).toBe(3)
    expect(addDaysISO('2026-03-07', 2)).toBe('2026-03-09')
    expect(listDaysISO('2026-03-07', '2026-03-09')).toEqual([
      '2026-03-07',
      '2026-03-08',
      '2026-03-09',
    ])
  })

  it('listDaysISO lists inclusive dates, empty when reversed', () => {
    expect(listDaysISO('2026-05-29', '2026-05-31')).toEqual([
      '2026-05-29',
      '2026-05-30',
      '2026-05-31',
    ])
    expect(listDaysISO('2026-05-31', '2026-05-29')).toEqual([])
  })

  it('listDaysISO returns a single-element array for a same-day range', () => {
    expect(listDaysISO('2026-06-15', '2026-06-15')).toEqual(['2026-06-15'])
  })

  it('listDaysISO rejects ranges too large to materialise safely', () => {
    expect(() => listDaysISO('1900-01-01', '2100-01-01')).toThrow(
      `Date range exceeds the ${MAX_MATERIALISED_DAYS}-day materialisation limit.`
    )
  })

  it('listDaysISO is empty for ANY end-before-start range, not just adjacent reversals', () => {
    expect(listDaysISO('2026-06-15', '2026-01-01')).toEqual([])
  })

  it('listDaysISO steps correctly across a month boundary', () => {
    expect(listDaysISO('2026-01-30', '2026-02-02')).toEqual([
      '2026-01-30',
      '2026-01-31',
      '2026-02-01',
      '2026-02-02',
    ])
    expect(listDaysISO('2024-02-27', '2024-03-01')).toEqual([
      '2024-02-27',
      '2024-02-28',
      '2024-02-29',
      '2024-03-01',
    ])
  })
})

describe('dateMath range predicates', () => {
  it("preserves hasRangeOverlap's public four-argument runtime arity", () => {
    expect(hasRangeOverlap.length).toBe(4)
  })

  it('getWeekday returns 0=Sun … 6=Sat', () => {
    expect(getWeekday('2026-05-31')).toBe(0)
    expect(getWeekday('2026-06-01')).toBe(1)
    expect(getWeekday('2026-05-29')).toBe(5)
  })

  it('startOfWeekISO snaps back to the week start Monday (default)', () => {
    expect(startOfWeekISO('2026-06-01')).toBe('2026-06-01')
    expect(startOfWeekISO('2026-06-03')).toBe('2026-06-01')
    expect(startOfWeekISO('2026-06-07')).toBe('2026-06-01')
    expect(startOfWeekISO('2026-05-31')).toBe('2026-05-25')
  })

  it('startOfWeekISO respects weekStartsOn=0 (Sunday)', () => {
    expect(startOfWeekISO('2026-06-11', 0)).toBe('2026-06-07')
    expect(startOfWeekISO('2026-06-07', 0)).toBe('2026-06-07')
    expect(startOfWeekISO('2026-06-08', 0)).toBe('2026-06-07')
  })

  it('isWithin is inclusive of both ends', () => {
    expect(isWithin('2026-05-10', '2026-05-01', '2026-05-31')).toBe(true)
    expect(isWithin('2026-05-01', '2026-05-01', '2026-05-31')).toBe(true)
    expect(isWithin('2026-05-31', '2026-05-01', '2026-05-31')).toBe(true)
    expect(isWithin('2026-06-01', '2026-05-01', '2026-05-31')).toBe(false)
  })

  it('hasRangeOverlap is inclusive at both ends of both ranges', () => {
    expect(hasRangeOverlap('2026-05-01', '2026-05-31', '2026-05-10', '2026-05-12')).toBe(true)
    expect(hasRangeOverlap('2026-05-01', '2026-05-10', '2026-05-10', '2026-05-20')).toBe(true)
    expect(hasRangeOverlap('2026-05-10', '2026-05-20', '2026-05-01', '2026-05-10')).toBe(true)
    expect(hasRangeOverlap('2026-05-01', '2026-05-09', '2026-05-10', '2026-05-20')).toBe(false)
    expect(hasRangeOverlap('2026-05-21', '2026-05-30', '2026-05-10', '2026-05-20')).toBe(false)
  })

  it('formatISODate/parseDate round-trip', () => {
    expect(formatISODate(parseDate('2026-05-29'))).toBe('2026-05-29')
  })

  it('rejects extended and derived five-digit years before they can masquerade as ISODate', () => {
    expect(() => formatISODate(parseDate('+012026-06-01'))).toThrow(/four-digit ISO year range/i)
    expect(() => addDaysISO('9999-12-31', 1)).toThrow(/four-digit ISO year range/i)
  })
})

describe('native calendar boundaries', () => {
  it('preserves literal calendar dates when Pacific/Apia skips a local day', () => {
    const previous = process.env.TZ
    process.env.TZ = 'Pacific/Apia'
    try {
      expect(parseDate('2011-12-29').getTimezoneOffset()).toBe(600)
      expect(parseDate('2011-12-31').getTimezoneOffset()).toBe(-840)
      expect.soft(listDaysISO('2011-12-30', '2011-12-31')).toEqual(['2011-12-30', '2011-12-31'])
      expect.soft(addDaysISO('2011-12-29', 1)).toBe('2011-12-30')
      expect.soft(addDaysISO('2011-12-30', 1)).toBe('2011-12-31')
      expect.soft(addDaysISO('2011-12-31', -1)).toBe('2011-12-30')
      expect.soft(getWeekday('2011-12-30')).toBe(5)
      expect.soft(startOfWeekISO('2011-12-30')).toBe('2011-12-26')
      expect.soft(startOfWeekISO('2012-01-01')).toBe('2011-12-26')
      expect.soft(startOfWeekISO('2012-01-01', 0)).toBe('2012-01-01')
      expect(calculateDayIndex('2011-12-31', '2011-12-30')).toBe(1)
      expect(listDaysISO('9999-12-31', '9999-12-31')).toEqual(['9999-12-31'])
      expect(() => addDaysISO('9999-12-31', 1)).toThrow(/four-digit ISO year range/i)
      expect(() => addDaysISO('0000-01-01', -1)).toThrow(/four-digit ISO year range/i)
      expect(() => addDaysISO('invalid', 1)).toThrow(RangeError)
    } finally {
      if (previous === undefined) delete process.env.TZ
      else process.env.TZ = previous
    }
  })

  it.each(['UTC', 'America/New_York', 'Europe/London', 'Pacific/Auckland'])(
    'preserves date-only arithmetic and local midnight in %s',
    (zone) => {
      const previous = process.env.TZ
      process.env.TZ = zone
      try {
        const expectedOffset = {
          'UTC': 0,
          'America/New_York': 300,
          'Europe/London': 0,
          'Pacific/Auckland': -780,
        }[zone]
        expect(parseDate('2026-01-15').getTimezoneOffset()).toBe(expectedOffset)
        for (const [start, end] of [
          ['2026-03-07', '2026-03-09'],
          ['2026-10-31', '2026-11-02'],
          ['2026-03-28', '2026-03-30'],
          ['2026-10-24', '2026-10-26'],
        ] as const) {
          expect(calculateDayIndex(end, start)).toBe(2)
          expect(calculateDayIndex(start, end)).toBe(-2)
          expect(addDaysISO(start, 2)).toBe(end)
          expect(listDaysISO(start, end)).toHaveLength(3)
          expect(formatISODate(parseDate(start))).toBe(start)
          expect(parseDate(start).getHours()).toBe(0)
        }
      } finally {
        if (previous === undefined) delete process.env.TZ
        else process.env.TZ = previous
      }
    }
  )

  it('keeps early years literal, including the leap year zero', () => {
    for (const value of ['0000-02-29', '0001-01-01', '0099-12-31', '0100-01-01']) {
      expect(formatISODate(parseDate(value))).toBe(value)
    }
    expect(calculateDayIndex('0100-01-01', '0099-12-31')).toBe(1)
    expect(addDaysISO('0099-12-31', 1)).toBe('0100-01-01')
    expect(addDaysISO('0000-02-28', 1)).toBe('0000-02-29')
  })

  it.each(['2026-02-30', '2026-13-01', '2026-00-01', '2026-6-01', 'invalid'])(
    'preserves invalid calendar input as an invalid date: %s',
    (value) => {
      expect(Number.isNaN(parseDate(value).getTime())).toBe(true)
      expect(Number.isNaN(calculateDayIndex(value, '2026-01-01'))).toBe(true)
      expect(() => addDaysISO(value, 1)).toThrow(RangeError)
    }
  )
})
