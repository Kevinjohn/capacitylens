import { isOneOf } from '@kevinjohn/adonisjs-lucid-checked-columns'

/** Accepts a weekday number, 0 (Sunday) to 6 (Saturday), in a JSON column. */
export const isWeekday = isOneOf([0, 1, 2, 3, 4, 5, 6] as const)
