import type { ID, TimeOff } from '@capacitylens/shared/types/entities'

// Reused for a bucket miss so a day with no time off doesn't allocate a throwaway array per
// resource-day (this runs days × resources times on every model rebuild).
/** Stable empty time-off list shared by rows with no time off. */
export const NO_TIME_OFF: TimeOff[] = []

/** Indexes rows by resource, preserving input order. */
export function groupByResourceId<T extends { resourceId: ID }>(rows: T[]): Map<ID, T[]> {
  const byResource = new Map<ID, T[]>()
  for (const row of rows) {
    const list = byResource.get(row.resourceId)
    if (list) list.push(row)
    else byResource.set(row.resourceId, [row])
  }
  return byResource
}
