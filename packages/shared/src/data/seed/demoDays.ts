import type { ISODate } from '../../types/entities.js'
import { addDaysISO } from '../../lib/dateMath.js'
import { SEED_WEEK } from './constants.js'

/** The date of `weekday` (1 = Monday … 7 = Sunday) in the week `week` weeks after the seed week. */
export function seedDay(week: number, weekday: number): ISODate {
  return addDaysISO(SEED_WEEK, week * 7 + weekday - 1)
}
