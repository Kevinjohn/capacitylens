import { startOfWeekISO } from '@capacitylens/shared/lib/dateMath'
import { isValidISODate } from '@capacitylens/shared/lib/isoDates'
import { resolveLeftEdgeDate } from './columnGeometry'
import type { ColumnGeometry } from './columnGeometry'
import type { ISODate } from '@capacitylens/shared/types/entities'

// Pure week-start snapping floors free scrolling backward and converges near an existing week boundary. Use the shared rounded scroll inverse so sub-pixel browser positions cannot select the prior week.

// A position within this many pixels of its week start is already aligned.
const CONVERGED_PX = 0.5

/** Column geometry and scroll position needed to find the prior week boundary. */
export interface WeekStartSnapTargetInput {
  geom: ColumnGeometry
  days: ISODate[]
  scrollLeft: number
  weekStartsOn: 0 | 1
}

/**
 * Purely resolves the current week's starting pixel offset from aligned dates and geometry. Empty windows and positions within half a pixel of the week start return null; unreadable dates return zero. The scroll inverse rounds sub-pixel positions before resolving their day so a near-boundary position cannot snap back a whole week.
 *
 * @throws Error when a non-empty date window and geometry are misaligned.
 */
export function resolveWeekStartSnapTarget({
  geom: geometry,
  days,
  scrollLeft,
  weekStartsOn,
}: WeekStartSnapTargetInput): number | null {
  if (days.length === 0) return null

  const leftDay = resolveLeftEdgeDate(geometry, days, scrollLeft)
  if (!isValidISODate(leftDay)) return 0
  const target = resolveDateOffset(geometry, startOfWeekISO(leftDay, weekStartsOn))
  // Already aligned (within the sub-pixel band) → null so the caller no-ops. Math.abs, not a signed
  // compare, so a (never-expected) forward target also converges rather than oscillates.
  return Math.abs(target - scrollLeft) <= CONVERGED_PX ? null : target
}

// A date's scroll offset, clamped to the start of the timeline.
function resolveDateOffset(geometry: ColumnGeometry, date: ISODate): number {
  return Math.max(0, geometry.getDateX(date))
}

/** The left-edge date read under the geometry that laid it out, and the geometry that replaces it. */
export interface AnchoredScrollInput extends WeekStartSnapTargetInput {
  previousGeom: ColumnGeometry
  /** Navigation moves the anchor to its week start; a width-only change keeps the exact date. */
  toWeekStart: boolean
}

/**
 * Resolves the scroll offset that keeps the left-edge date in place when the column geometry
 * changes. Returns undefined for an empty window.
 *
 * @throws Error when a non-empty date window and the previous geometry are misaligned.
 */
export function resolveAnchoredScrollLeft({
  previousGeom,
  geom: geometry,
  days,
  scrollLeft,
  weekStartsOn,
  toWeekStart,
}: AnchoredScrollInput): number | undefined {
  const leftDay = resolveLeftEdgeDate(previousGeom, days, scrollLeft)
  if (leftDay === undefined) return undefined
  return resolveDateOffset(geometry, toWeekStart ? startOfWeekISO(leftDay, weekStartsOn) : leftDay)
}
