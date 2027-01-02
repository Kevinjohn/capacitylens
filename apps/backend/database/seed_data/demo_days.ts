import type { ISODate } from '@capacitylens/shared/types/entities'
import { addDaysISO, getWeekday } from '@capacitylens/shared/lib/dateMath'
import { SEED_WEEK } from '#database/seed_data/constants'

/** The date of `weekday` (1 = Monday … 7 = Sunday) in the week `week` weeks after the seed week. */
export function seedDay(week: number, weekday: number): ISODate {
  return addDaysISO(SEED_WEEK, week * 7 + weekday - 1)
}

/** The next Monday for a weekend date; weekdays need no demo-window adjustment. */
export function nextMondayAfterWeekend(date: ISODate): ISODate | null {
  const weekday = getWeekday(date)
  return weekday === 6 ? addDaysISO(date, 2) : weekday === 0 ? addDaysISO(date, 1) : null
}
