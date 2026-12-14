import { isValidISODate } from '@capacitylens/shared/lib/isoDates'

/** Only a start edit can advance the end. Leave open or incomplete ranges alone. */
export function createDateRangeStartChange(
  setStart: (value: string) => void,
  end: string,
  setEnd: (value: string) => void
) {
  return (start: string) => {
    setStart(start)
    if (isValidISODate(start) && isValidISODate(end) && start > end) setEnd(start)
  }
}
