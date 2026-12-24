import { isOnClosure, isOnTimeOff } from '@capacitylens/shared/lib/capacity'
import { getWeekday } from '@capacitylens/shared/lib/dateMath'
import { hasEffectiveWeekDay } from '@capacitylens/shared/lib/workingWeek'
import type { EffectiveWorkingWeek } from '@capacitylens/shared/lib/workingWeek'
import { isExternalResource } from '@capacitylens/shared/types/entities'
import type { Closure, ISODate, Resource, TimeOff } from '@capacitylens/shared/types/entities'

/** Why a booking may not start on a date: its working calendar, or time off and closures. */
export type PlacementBlockReason = 'non-working' | 'time-off'

interface ResolvePlacementBlockReasonInput {
  resource: Resource
  date: ISODate
  /** The resource's resolved week, so a caller checking many dates resolves it once. */
  effectiveWeek: EffectiveWorkingWeek
  /** Whether the start may fall outside the working week. It never bypasses time off or closures. */
  ignoreWorkingDays: boolean
  /** Time off for any resource, or `ignored` when this surface leaves that rule to the server. */
  timeOff: TimeOff[] | 'ignored'
  /** Company closures, or `ignored` when they do not refuse a start on this surface. */
  closures: Closure[] | 'ignored'
}

/**
 * Resolves why a booking may not start on this resource and date, or `null` when it may. Every
 * schedule surface asks this one rule and states its differences as options. Only the start is
 * judged: a span may cross later blocked dates. Externals follow the company week and skip time off
 * and closures.
 */
export function resolvePlacementBlockReason({
  resource,
  date,
  effectiveWeek,
  ignoreWorkingDays,
  timeOff,
  closures,
}: ResolvePlacementBlockReasonInput): PlacementBlockReason | null {
  if (!ignoreWorkingDays && !hasEffectiveWeekDay(effectiveWeek, getWeekday(date))) {
    return 'non-working'
  }
  const isAbsent =
    timeOff !== 'ignored' &&
    !isExternalResource(resource) &&
    isOnTimeOff(resource.id, date, timeOff)
  const isClosed = closures !== 'ignored' && isOnClosure(resource, date, closures)
  return isAbsent || isClosed ? 'time-off' : null
}
