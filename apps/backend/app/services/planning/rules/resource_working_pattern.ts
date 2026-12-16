/** True when every half day is also a working day. */
export function areHalfDaysWithinWorkingDays(
  workingDays: readonly unknown[],
  halfDays: readonly unknown[]
): boolean {
  return halfDays.every((day) => workingDays.includes(day))
}

/** True when `actual` is a weekday list equal to `expected`, in the same order. */
export function isSameWeekdays(actual: unknown, expected: readonly number[]): boolean {
  return (
    Array.isArray(actual) &&
    actual.length === expected.length &&
    actual.every((day, index) => day === expected[index])
  )
}
