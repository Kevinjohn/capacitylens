import { countDaysInMonth } from './isoDates.js'
import type { ISODate, Weekday } from '../types/entities.js'

/** Defensive allocation ceiling for materialised date arrays (~100 calendar years).
 * Re-exported as `MAX_SPAN_DAYS` (schedulingDays), one number, two names. */
export const MAX_MATERIALISED_DAYS = 36_500

/** Last date in the four-digit ISO year domain this module owns (see `assertFourDigitISODate`).
 * Every span/repeat ceiling clamps against this constant so the scheduling and repeat paths can
 * never disagree on where the calendar ends. */
export const MAX_ISO_DATE = '9999-12-31' as ISODate

// Calendar offsets use UTC representations of date-only values, never local elapsed time.
// Inputs are validated ISO dates at write boundaries. Invalid input stays invalid so callers
// surface upstream validation faults instead of silently normalising calendar dates.

function parseCalendarDate(date: ISODate, utc: boolean): Date {
  const match = /^(\d{4}|[+-]\d{6})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return new Date(Number.NaN)
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > countDaysInMonth(year, month)) {
    return new Date(Number.NaN)
  }
  // setFullYear avoids Date's special constructor interpretation of years 0–99 as 1900–1999.
  const result = new Date(0)
  if (utc) {
    result.setUTCHours(0, 0, 0, 0)
    result.setUTCFullYear(year, month - 1, day)
  } else {
    result.setHours(0, 0, 0, 0)
    result.setFullYear(year, month - 1, day)
  }
  return result
}

/**
 * Parse a validated date-only ISO string ("YYYY-MM-DD") to a local Date at midnight.
 *
 * @param date a validated `ISODate` (see the module precondition above). An invalid or
 * unpadded string parses to an **Invalid Date**, which makes a later `formatISODate`
 * throw a RangeError, surface that as the upstream-validation bug it is, don't catch it here.
 */
export function parseDate(date: ISODate): Date {
  return parseCalendarDate(date, false)
}

/**
 * Returns the candidate as an `ISODate` when it has the four-digit, zero-padded shape.
 *
 * @throws `RangeError` for any other shape, so every out-of-domain year fails the same way.
 */
export function assertFourDigitISODate(candidate: string): ISODate {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) {
    throw new RangeError('Date falls outside the supported four-digit ISO year range.')
  }
  return candidate
}

/** Serialize the UTC representation used for date-only arithmetic. */
function formatCalendarDate(date: Date): ISODate {
  return assertFourDigitISODate(date.toISOString().replace(/T.*$/, ''))
}

/** Format a Date back to a date-only ISO string within the four-digit product year domain. */
export function formatISODate(date: Date): ISODate {
  const year = date.getFullYear()
  if (!Number.isFinite(year)) throw new RangeError('Invalid time value')
  if (year < 0 || year > 9999) {
    throw new RangeError('Date falls outside the supported four-digit ISO year range.')
  }
  return assertFourDigitISODate(
    `${String(year).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  )
}

/** Whole-calendar-day offset of `date` from `origin` (may be negative).
 * Both args must be validated `ISODate`s (see the module precondition); an invalid one
 * yields `NaN` here, which the geometry callers (columnGeometry's `xForDateInGeom` /
 * `widthForDates`) `Number.isFinite`-guard to 0. */
export function calculateDayIndex(date: ISODate, origin: ISODate): number {
  return (
    (parseCalendarDate(date, true).getTime() - parseCalendarDate(origin, true).getTime()) /
    86_400_000
  )
}

/** Add (or subtract, with a negative `days`) whole days to a date-only ISO string.
 * `date` must be a validated `ISODate` (see the module precondition), an invalid one
 * produces an Invalid Date and serialisation throws RangeError. */
export function addDaysISO(date: ISODate, days: number): ISODate {
  const result = parseCalendarDate(date, true)
  result.setUTCDate(result.getUTCDate() + Math.trunc(days))
  return formatCalendarDate(result)
}

/** Inclusive day count of [start, end]: end - start + 1. Can be <= 0 if reversed. */
export function countDaysInclusive(start: ISODate, end: ISODate): number {
  return calculateDayIndex(end, start) + 1
}

/** Return a new array of validated ISO dates in the inclusive range; reversed ranges return an empty array.
 * Pure; inputs must be validated ISO dates.
 * @throws RangeError when the range exceeds MAX_MATERIALISED_DAYS or formatting leaves the supported date domain; no date array is returned. */
export function listDaysISO(start: ISODate, end: ISODate): ISODate[] {
  const count = countDaysInclusive(start, end)
  if (count <= 0) return []
  if (count > MAX_MATERIALISED_DAYS) {
    throw new RangeError(
      `Date range exceeds the ${MAX_MATERIALISED_DAYS}-day materialisation limit.`
    )
  }
  const out: ISODate[] = []
  // Parse once because capacity-window calculations materialize many dates on the render path.
  const cursor = parseCalendarDate(start, true)
  for (let i = 0; i < count; i++) {
    out.push(formatCalendarDate(cursor))
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return out
}

/** Weekday (0=Sun … 6=Sat) of a date-only ISO string. */
export function getWeekday(date: ISODate): Weekday {
  return parseCalendarDate(date, true).getUTCDay() as Weekday
}

/** The start of the week containing `date`.
 * `weekStartsOn`: 0 = Sunday, 1 = Monday (default, ISO-style). */
export function startOfWeekISO(date: ISODate, weekStartsOn: 0 | 1 = 1): ISODate {
  return addDaysISO(date, -((getWeekday(date) - weekStartsOn + 7) % 7))
}

/** Is `date` within the inclusive range [start, end]? Zero-padded YYYY-MM-DD strings
 * sort chronologically, so a plain string compare is exact and avoids three date-parsing
 * calls, and this is the scheduler's hottest path (called per resource × per day ×
 * per allocation when building day capacity). The zero-padding assumption is not just
 * convention: `validateDateRange` (integrity.ts) rejects any non-`YYYY-MM-DD` date at
 * every write boundary (store add/update, import, server validate), so an
 * unpadded date like "2026-6-1" can never reach this comparison. */
export function isWithin(date: ISODate, start: ISODate, end: ISODate): boolean {
  return date >= start && date <= end
}

/** Do the two inclusive ranges [aStart, aEnd] and [bStart, bEnd] share at least one day?
 * Both ends are closed on both sides: a range that merely touches the other's edge
 * overlaps, which is what every caller (timeline intersection, keyboard-nudge visibility)
 * means by "still on screen". Same zero-padded lexicographic compare as `isWithin`, for the
 * same reason: exact, and no date parsing on a hot path. */
export function hasRangeOverlap(
  aStart: ISODate,
  aEnd: ISODate,
  bStart: ISODate,
  bEnd: ISODate
): boolean {
  return aEnd >= bStart && aStart <= bEnd
}

/** Index of the first entry of the sorted, de-duplicated `dates` that is >= `target`
 * (`dates.length` when every entry is earlier). Date-only ISO strings are zero-padded, so
 * lexicographic order is chronological order and a plain string compare is a valid ordering. */
function resolveFirstDateIndexAtOrAfter(dates: ISODate[], target: ISODate): number {
  let lowerIndex = 0
  let upperIndex = dates.length
  while (lowerIndex < upperIndex) {
    const middleIndex = (lowerIndex + upperIndex) >> 1
    const middleDate = dates[middleIndex]
    if (middleDate !== undefined && middleDate < target) lowerIndex = middleIndex + 1
    else upperIndex = middleIndex
  }
  return lowerIndex
}

/** Indexes each row under the queried dates it covers so capacity lookup reads only overlapping rows. Preserve source insertion order because floating-point sums depend on it. */
export function bucketByCoveredDate<T extends { startDate: ISODate; endDate: ISODate }>(
  rows: T[],
  dates: ISODate[]
): Map<ISODate, T[]> {
  const byDate = new Map<ISODate, T[]>()
  for (const row of rows) {
    for (let i = resolveFirstDateIndexAtOrAfter(dates, row.startDate); i < dates.length; i++) {
      const date = dates[i]
      if (date === undefined) continue
      if (date > row.endDate) break
      const list = byDate.get(date)
      if (list) list.push(row)
      else byDate.set(date, [row])
    }
  }
  return byDate
}
