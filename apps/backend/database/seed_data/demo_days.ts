import type { ISODate } from '@capacitylens/shared/types/entities'
import { addDaysISO } from '@capacitylens/shared/lib/dateMath'
import { SEED_WEEK } from '#database/seed_data/constants'

/** The date of `weekday` (1 = Monday … 7 = Sunday) in the week `week` weeks after the seed week. */
export function seedDay(week: number, weekday: number): ISODate {
  return addDaysISO(SEED_WEEK, week * 7 + weekday - 1)
}
