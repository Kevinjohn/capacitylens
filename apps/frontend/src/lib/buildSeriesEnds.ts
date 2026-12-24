import type { Allocation, ISODate } from '@capacitylens/shared/types/entities'

/** Builds the last end date of each linked repeat series, keyed `companyId\u0000seriesId`. Callers
 * leave out the bookings whose dates they do not trust: an end date is compared as text, so a
 * corrupt one could win. */
export function buildSeriesEnds(allocations: readonly Allocation[]): Map<string, ISODate> {
  const seriesEndByKey = new Map<string, ISODate>()
  for (const { companyId, seriesId, endDate } of allocations) {
    if (!seriesId) continue
    const key = `${companyId}\u0000${seriesId}`
    const current = seriesEndByKey.get(key)
    if (current === undefined || endDate > current) seriesEndByKey.set(key, endDate)
  }
  return seriesEndByKey
}
