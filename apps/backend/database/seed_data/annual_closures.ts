import type { AppData, ISODate } from '@capacitylens/shared/types/entities'
import { addDaysISO, assertFourDigitISODate, getWeekday } from '@capacitylens/shared/lib/dateMath'
import { SEED_TIMESTAMP, STUDIO } from '#database/seed_data/constants'

/** A four-digit ISO date; a year outside 0000–9999 throws a RangeError. */
function isoDate(year: number, month: number, day: number): ISODate {
  const pad = (value: number, width: number) => String(value).padStart(width, '0')
  return assertFourDigitISODate(`${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`)
}

/** Easter Sunday of a Gregorian year (the anonymous Gregorian computus). Pure. */
export function findEasterSunday(year: number): ISODate {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return isoDate(year, month, day)
}

/** US Thanksgiving: the fourth Thursday of November. Pure. */
export function findThanksgiving(year: number): ISODate {
  const firstOfNovember = isoDate(year, 11, 1)
  const firstThursday = addDaysISO(firstOfNovember, (4 - getWeekday(firstOfNovember) + 7) % 7)
  return addDaysISO(firstThursday, 21)
}

/** US Independence Day as observed: July 4, or the Friday before or Monday after a weekend. Pure. */
export function findIndependenceDay(year: number): ISODate {
  const fourth = isoDate(year, 7, 4)
  const shift = new Map<number, number>([
    [6, -1],
    [0, 1],
  ])
  return addDaysISO(fourth, shift.get(getWeekday(fourth)) ?? 0)
}

/** Each annual closure's id, name and inclusive span in a given year. */
const ANNUAL_CLOSURES: readonly (readonly [
  id: string,
  name: string,
  span: (year: number) => readonly [ISODate, ISODate],
])[] = [
  [
    'cl-easter',
    'Easter',
    (year) => {
      const easter = findEasterSunday(year)
      return [addDaysISO(easter, -2), addDaysISO(easter, 1)]
    },
  ],
  [
    'cl-independence-day',
    'Independence Day',
    (year) => [findIndependenceDay(year), findIndependenceDay(year)],
  ],
  [
    'cl-thanksgiving',
    'Thanksgiving & Black Friday',
    (year) => {
      const thanksgiving = findThanksgiving(year)
      return [thanksgiving, addDaysISO(thanksgiving, 1)]
    },
  ],
  [
    'cl-winter-shutdown',
    'Christmas & New Year shutdown',
    (year) => [isoDate(year, 12, 24), isoDate(year + 1, 1, 1)],
  ],
]

/**
 * The demo studio's annual closures on their real calendar dates: each closure's next occurrence
 * that has not ended before `weekStart`, so the demo always shows the coming holidays.
 *
 * @throws RangeError when an occurrence falls outside the four-digit year range.
 */
export function buildAnnualClosures(weekStart: ISODate): AppData['closures'] {
  const year = Number(weekStart.slice(0, 4))
  return ANNUAL_CLOSURES.map(([id, name, span]) => {
    // The winter shutdown starts in one year and ends in the next, so last year's may still run.
    const lastYear = year > 0 ? span(year - 1) : undefined
    const thisYear = span(year)
    const [startDate, endDate] =
      lastYear && lastYear[1] >= weekStart
        ? lastYear
        : thisYear[1] < weekStart
          ? span(year + 1)
          : thisYear
    return {
      id,
      companyId: STUDIO,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
      name,
      startDate,
      endDate,
    }
  })
}
