import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  formatDayCount,
  formatDayMonth,
  formatDayMonthEndpoint,
  formatDayMonthRange,
  formatInstantDate,
  formatMonthYear,
  formatScheduleDateRange,
  formatShortDate,
  formatShortDateEndpoint,
  formatShortDateRange,
  formatWeekColumnRange,
  formatWeekdayScheduleDate,
} from './dateDisplay'
import type { DateStyle } from '@capacitylens/shared/types/entities'
import type { ISODate } from '@capacitylens/shared/types/entities'

const dateLocaleMocks = vi.hoisted(() => ({ readActiveDateLocale: vi.fn() }))
vi.mock('@/i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n')>()),
  readActiveDateLocale: dateLocaleMocks.readActiveDateLocale,
}))

// The company date style each formatter call below is given; a test switches it with setStyle.
let style: DateStyle = 'day-month'
const setStyle = (next: DateStyle) => {
  style = next
}

beforeEach(() => {
  dateLocaleMocks.readActiveDateLocale.mockReturnValue('en-GB')
  setStyle('day-month')
})

const invalidDate = 'not-a-date' as ISODate

describe('formatShortDate', () => {
  it('renders abbreviated weekday + ordinal day + abbreviated month, with no year', () => {
    expect(formatShortDate('2026-07-01', style)).toBe('Wed 1st Jul')
    expect(formatShortDate('2026-06-10', style)).toBe('Wed 10th Jun')
  })

  it('uses the correct English ordinal suffixes', () => {
    expect(formatShortDate('2026-07-02', style)).toBe('Thu 2nd Jul')
    expect(formatShortDate('2026-07-03', style)).toBe('Fri 3rd Jul')
    expect(formatShortDate('2026-07-11', style)).toBe('Sat 11th Jul')
    expect(formatShortDate('2026-07-21', style)).toBe('Tue 21st Jul')
    expect(formatShortDate('2026-07-22', style)).toBe('Wed 22nd Jul')
  })

  it('resolves date presentation through the active i18n locale seam', () => {
    expect(formatShortDate('2026-06-10', style)).toBe('Wed 10th Jun')
  })

  it('always carries the ordinal, even under a non-ordinal style', () => {
    setStyle('month-day')
    expect(formatShortDate('2026-06-10', style)).toBe('Wed Jun 10th')
  })

  it('surfaces an invalid upstream date instead of hiding it', () => {
    expect(() => formatShortDate(invalidDate, style)).toThrow(RangeError)
  })
})

describe('formatShortDateRange', () => {
  it('degrades a same-day range to formatShortDate', () => {
    expect(formatShortDateRange('2026-06-10', '2026-06-10', style)).toBe(
      formatShortDate('2026-06-10', style)
    )
  })

  it('collapses a same-month range under day-month order', () => {
    expect(formatShortDateRange('2026-06-05', '2026-06-08', style)).toBe('Fri 5th – Mon 8th Jun')
  })

  it('shows the month at both ends for a cross-month range under day-month order', () => {
    expect(formatShortDateRange('2026-06-05', '2026-07-08', style)).toBe(
      'Fri 5th Jun – Wed 8th Jul'
    )
  })

  it('collapses a same-month range under month-day order', () => {
    setStyle('month-day')
    expect(formatShortDateRange('2026-06-05', '2026-06-08', style)).toBe('Fri Jun 5th – Mon 8th')
  })

  it('shows the month at both ends for a cross-month range under month-day order', () => {
    setStyle('month-day')
    expect(formatShortDateRange('2026-06-05', '2026-07-08', style)).toBe(
      'Fri Jun 5th – Wed Jul 8th'
    )
  })

  it('spells out both years for a cross-year range under day-month order', () => {
    expect(formatShortDateRange('2026-06-05', '2027-06-08', style)).toBe(
      'Fri 5th Jun 2026 – Tue 8th Jun 2027'
    )
  })

  it('spells out both years for a cross-year range under month-day order', () => {
    setStyle('month-day')
    expect(formatShortDateRange('2026-06-05', '2027-06-08', style)).toBe(
      'Fri Jun 5th, 2026 – Tue Jun 8th, 2027'
    )
  })
})

describe('formatDayMonth', () => {
  it('renders day + abbreviated month, with no weekday, ordinal or year', () => {
    expect(formatDayMonth('2026-07-01', style)).toBe('1 Jul')
    expect(formatDayMonth('2026-06-10', style)).toBe('10 Jun')
  })

  it('stays terser than the list form it sits beside', () => {
    expect(formatDayMonth('2026-06-10', style).length).toBeLessThan(
      formatShortDate('2026-06-10', style).length
    )
  })

  it('surfaces an invalid upstream date instead of hiding it', () => {
    expect(() => formatDayMonth(invalidDate, style)).toThrow(RangeError)
  })
})

describe('formatDayMonthRange', () => {
  it('degrades a same-day range to formatDayMonth', () => {
    expect(formatDayMonthRange('2026-09-09', '2026-09-09', style)).toBe(
      formatDayMonth('2026-09-09', style)
    )
  })

  it('collapses a same-month range under day-month order', () => {
    expect(formatDayMonthRange('2026-09-09', '2026-09-14', style)).toBe('9 – 14 Sep')
  })

  it('shows both months for a cross-month range under day-month order', () => {
    expect(formatDayMonthRange('2026-09-09', '2026-10-14', style)).toBe('9 Sep – 14 Oct')
  })
})

describe('formatWeekColumnRange', () => {
  it('omits years for a cross-year range in an ordered week-column run', () => {
    expect(formatWeekColumnRange('2026-12-28', '2027-01-03', style)).toBe('28 Dec – 3 Jan')
    expect(formatWeekColumnRange('2026-12-28', '2027-01-03', style)).not.toBe(
      formatDayMonthRange('2026-12-28', '2027-01-03', style)
    )
  })

  it.each([
    ['day-month', '28 Dec – 3 Jan'],
    ['day-ordinal-month', '28th Dec – 3rd Jan'],
    ['month-day', 'Dec 28 – Jan 3'],
    ['month-day-ordinal', 'Dec 28th – Jan 3rd'],
  ] as const)('follows the %s active date style', (name, expected) => {
    setStyle(name)
    expect(formatWeekColumnRange('2026-12-28', '2027-01-03', style)).toBe(expected)
  })
})

describe('range endpoints stated in full', () => {
  it('matches the plain single-date form when both ends share a year', () => {
    expect(formatDayMonthEndpoint('2026-09-09', '2026-09-14', style)).toBe(
      formatDayMonth('2026-09-09', style)
    )
    expect(formatShortDateEndpoint('2026-09-09', '2026-10-14', style)).toBe(
      formatShortDate('2026-09-09', style)
    )
  })

  it('spells out the year at both ends across a year boundary, so neither reads backwards', () => {
    expect(formatDayMonthEndpoint('2026-12-28', '2027-01-08', style)).toBe('28 Dec 2026')
    expect(formatDayMonthEndpoint('2027-01-08', '2026-12-28', style)).toBe('8 Jan 2027')
    expect(formatShortDateEndpoint('2026-12-28', '2027-01-08', style)).toBe('Mon 28th Dec 2026')
  })

  it('follows the active style like every other helper', () => {
    setStyle('month-day-ordinal')
    expect(formatDayMonthEndpoint('2026-12-28', '2027-01-08', style)).toBe('Dec 28th, 2026')
  })

  it('surfaces an invalid upstream date instead of hiding it', () => {
    expect(() => formatDayMonthEndpoint(invalidDate, '2026-09-14', style)).toThrow(RangeError)
    expect(() => formatDayMonthEndpoint('2026-09-14', invalidDate, style)).toThrow(RangeError)
  })
})

describe('formatMonthYear', () => {
  it('renders month + year, unaffected by the active style', () => {
    setStyle('month-day-ordinal')
    expect(formatMonthYear('2026-09-09')).toBe('Sep 2026')
  })
})

describe('formatWeekdayScheduleDate', () => {
  it('renders weekday + full date, with no ordinal, under day-month order', () => {
    expect(formatWeekdayScheduleDate('2026-09-09', style)).toBe('Wed 9 Sep 2026')
  })

  it('renders weekday + full date, with no ordinal, under month-day order', () => {
    setStyle('month-day')
    expect(formatWeekdayScheduleDate('2026-09-09', style)).toBe('Wed Sep 9, 2026')
  })

  it('does not gain an ordinal under an ordinal style', () => {
    setStyle('day-ordinal-month')
    expect(formatWeekdayScheduleDate('2026-09-09', style)).toBe('Wed 9 Sep 2026')
  })
})

describe('formatDayCount', () => {
  it('counts inclusively and pluralises', () => {
    expect(formatDayCount('2026-07-01', '2026-07-05')).toBe('5 days')
    expect(formatDayCount('2026-06-12', '2026-06-22')).toBe('11 days')
  })

  it('uses the singular for a one-day range', () => {
    expect(formatDayCount('2026-07-01', '2026-07-01')).toBe('1 day')
  })

  it('clamps a reversed range to "0 days" rather than going negative', () => {
    expect(formatDayCount('2026-07-05', '2026-07-01')).toBe('0 days')
  })

  it('surfaces an invalid upstream range instead of rendering a NaN label', () => {
    expect(() => formatDayCount(invalidDate, '2026-07-01')).toThrow(RangeError)
    expect(() => formatDayCount('2026-07-01', invalidDate)).toThrow(RangeError)
  })
})

describe('schedule dates', () => {
  it('shows the year once for a same-year range', () => {
    expect(formatScheduleDateRange('2026-09-07', '2026-10-04', style)).toBe('7 Sep – 4 Oct 2026')
  })

  it('shows both years for a cross-year range', () => {
    expect(formatScheduleDateRange('2026-12-28', '2027-01-08', style)).toBe(
      '28 Dec 2026 – 8 Jan 2027'
    )
  })

  it('shows one full date for a single-day range', () => {
    expect(formatScheduleDateRange('2026-09-10', '2026-09-10', style)).toBe('10 Sep 2026')
  })

  it('resolves schedule dates through the active locale on every call', () => {
    dateLocaleMocks.readActiveDateLocale.mockReturnValue('fr')

    expect(formatScheduleDateRange('2026-09-07', '2026-10-04', style)).toBe('7 sept. – 4 oct. 2026')
  })

  it('surfaces invalid upstream schedule dates', () => {
    expect(() => formatScheduleDateRange(invalidDate, '2026-09-10', style)).toThrow(RangeError)
  })
})

const STYLE_TABLE: Record<
  DateStyle,
  {
    single: string
    sameMonth: string
    crossMonth: string
    sameMonthWithYear: string
    crossMonthSameYearWithYear: string
    crossYear: string
    crossYearNoYearHelper: string
  }
> = {
  'day-month': {
    single: '9 Sep',
    sameMonth: '9 – 14 Sep',
    crossMonth: '9 Sep – 14 Oct',
    sameMonthWithYear: '9 – 14 Sep 2026',
    crossMonthSameYearWithYear: '9 Sep – 14 Oct 2026',
    crossYear: '28 Dec 2026 – 8 Jan 2027',
    crossYearNoYearHelper: '9 Sep 2026 – 9 Sep 2027',
  },
  'day-ordinal-month': {
    single: '9th Sep',
    sameMonth: '9th – 14th Sep',
    crossMonth: '9th Sep – 14th Oct',
    sameMonthWithYear: '9th – 14th Sep 2026',
    crossMonthSameYearWithYear: '9th Sep – 14th Oct 2026',
    crossYear: '28th Dec 2026 – 8th Jan 2027',
    crossYearNoYearHelper: '9th Sep 2026 – 9th Sep 2027',
  },
  'month-day': {
    single: 'Sep 9',
    sameMonth: 'Sep 9 – 14',
    crossMonth: 'Sep 9 – Oct 14',
    sameMonthWithYear: 'Sep 9 – 14, 2026',
    crossMonthSameYearWithYear: 'Sep 9 – Oct 14, 2026',
    crossYear: 'Dec 28, 2026 – Jan 8, 2027',
    crossYearNoYearHelper: 'Sep 9, 2026 – Sep 9, 2027',
  },
  'month-day-ordinal': {
    single: 'Sep 9th',
    sameMonth: 'Sep 9th – 14th',
    crossMonth: 'Sep 9th – Oct 14th',
    sameMonthWithYear: 'Sep 9th – 14th, 2026',
    crossMonthSameYearWithYear: 'Sep 9th – Oct 14th, 2026',
    crossYear: 'Dec 28th, 2026 – Jan 8th, 2027',
    crossYearNoYearHelper: 'Sep 9th, 2026 – Sep 9th, 2027',
  },
}

describe.each(Object.entries(STYLE_TABLE))('date style %s', (name, cells) => {
  beforeEach(() => setStyle(name as DateStyle))

  it('formats a single date with no year (formatDayMonth)', () => {
    expect(formatDayMonth('2026-09-09', style)).toBe(cells.single)
  })

  it('formats a same-month range with no year (formatDayMonthRange)', () => {
    expect(formatDayMonthRange('2026-09-09', '2026-09-14', style)).toBe(cells.sameMonth)
  })

  it('formats a cross-month range with no year (formatDayMonthRange)', () => {
    expect(formatDayMonthRange('2026-09-09', '2026-10-14', style)).toBe(cells.crossMonth)
  })

  it('spells out both years when a year-less range crosses one (formatDayMonthRange)', () => {
    // Same month, different years: without the year both endpoints would read alike and a
    // year-long allocation would claim to start and end on one day.
    expect(formatDayMonthRange('2026-09-09', '2027-09-09', style)).toBe(cells.crossYearNoYearHelper)
  })

  it('formats a same-month range with year (formatScheduleDateRange)', () => {
    expect(formatScheduleDateRange('2026-09-09', '2026-09-14', style)).toBe(cells.sameMonthWithYear)
  })

  it('formats a same-year cross-month range with year (formatScheduleDateRange)', () => {
    expect(formatScheduleDateRange('2026-09-09', '2026-10-14', style)).toBe(
      cells.crossMonthSameYearWithYear
    )
  })

  it('formats a cross-year range (formatScheduleDateRange)', () => {
    expect(formatScheduleDateRange('2026-12-28', '2027-01-08', style)).toBe(cells.crossYear)
  })
})

// The instant formatters render on the viewer's own clock. Assertions stay locale-agnostic on
// purpose: these deliberately take no locale argument (see the module's "Instants" note), so pinning
// literal en-GB or en-US output would pin the CI runner's ICU default rather than the contract.
describe('formatInstantDate', () => {
  // The vitest environment fixes TZ=UTC, so 13:45Z is 13:45 local here.
  const instant = '2026-07-14T13:45:00.000Z'

  it("uses the browser's default locale", () => {
    expect(formatInstantDate(instant)).toBe(new Date(instant).toLocaleDateString())
  })

  it('drops the time for the date-only form', () => {
    expect(formatInstantDate(instant)).not.toContain(':')
    expect(formatInstantDate(instant)).not.toContain('45')
  })

  it('resolves the local calendar day rather than slicing the UTC string', () => {
    const lateEvening = '2026-07-14T23:30:00.000Z'
    const local = new Date(lateEvening)
    expect(formatInstantDate(lateEvening)).toBe(local.toLocaleDateString())
    expect(formatInstantDate(lateEvening)).toContain(String(local.getDate()))
  })

  it('degrades an unparseable timestamp to Invalid Date instead of throwing', () => {
    expect(formatInstantDate('not-a-timestamp')).toBe('Invalid Date')
  })
})

describe('an unrecognised style', () => {
  it('reads as the default instead of throwing out of every formatter', () => {
    setStyle('year-month-day' as DateStyle)

    expect(formatDayMonth('2026-09-09', style)).toBe('9 Sep')
    expect(formatShortDate('2026-09-09', style)).toBe('Wed 9th Sep')
  })
})

describe('native locale formatting', () => {
  it('switches cached month and weekday formatters with the active locale', () => {
    expect(formatShortDate('2026-09-01', style)).toBe('Tue 1st Sep')
    dateLocaleMocks.readActiveDateLocale.mockReturnValue('fr')
    expect(formatShortDate('2026-09-01', style)).toBe('mar. 1er sept.')
    expect(formatMonthYear('2026-09-01')).toBe('sept. 2026')
    dateLocaleMocks.readActiveDateLocale.mockReturnValue('en-GB')
    expect(formatShortDate('2026-09-01', style)).toBe('Tue 1st Sep')
    expect(formatMonthYear('2026-09-01')).toBe('Sep 2026')
  })
})
