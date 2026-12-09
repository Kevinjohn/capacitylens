import { isValidISODate } from '@capacitylens/shared/lib/isoDates'
import type { ISODate } from '@capacitylens/shared/types/entities'

/** Returns true when a valid end date falls strictly before the company's current date. */
export function isEndDateInPast(endDate: string | undefined, today: ISODate | null): boolean {
  if (!endDate || !today || !isValidISODate(endDate)) return false
  return endDate < today
}

/**
 * Returns true when saving should ask to confirm a past end date: creating a record with a past end
 * date, or changing an existing record's end date to one in the past. Editing an unrelated field on
 * a record whose end date was already in the past does not prompt again.
 */
export function shouldConfirmPastEndDate({
  endDate,
  previousEndDate,
  today,
}: {
  endDate: string | undefined
  /** The stored end date when editing an existing record, or undefined when creating a new one. */
  previousEndDate?: string | undefined
  today: ISODate | null
}): boolean {
  if (previousEndDate !== undefined && endDate === previousEndDate) return false
  return isEndDateInPast(endDate, today)
}
