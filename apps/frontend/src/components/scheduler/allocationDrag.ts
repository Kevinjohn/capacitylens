import { applyGesture } from '@/lib/gestureMath'
import type { DateRange, DragMode, GestureOptions } from '@/lib/gestureMath'
import { countSpanDays } from '@capacitylens/shared/lib/schedulingDays'
import {
  hasNoEffectiveWorkingDays,
  resolveEffectiveWorkingWeek,
} from '@capacitylens/shared/lib/workingWeek'
import type { EffectiveWorkingWeek } from '@capacitylens/shared/lib/workingWeek'
import { MAX_HOURS_PER_DAY } from '@capacitylens/shared/types/entities'
import type { Allocation, ID, Resource, Weekday } from '@capacitylens/shared/types/entities'
import { resolvePlacementBlockReason } from './creationAvailability'

interface ResolveVolumePreservingHoursInput {
  previousDate: DateRange
  next: DateRange
  options: GestureOptions
  hoursPerDay: number
}

/** A snapped pointer drag or keyboard nudge. */
export interface BookingGesture {
  mode: DragMode
  deltaDays: number
}

interface ResolveBookingLandingInput {
  allocation: Pick<
    Allocation,
    'resourceId' | 'startDate' | 'endDate' | 'hoursPerDay' | 'ignoreWorkingDays'
  >
  gesture: BookingGesture
  /** The row the booking lands on: its own, or another resource's for a reassignment. */
  targetResourceId: ID
  calendar: { resources: Resource[]; companyWorkingDays: Weekday[] }
  /** Whether the company schedules in whole days, so a resize keeps the total work. */
  isDays: boolean
}

/** Where a gesture would put a booking, or why it may not land there. */
export type BookingLandingResult =
  | { kind: 'unchanged' }
  | { kind: 'refused'; reason: 'no-effective-days' | 'non-working-start' }
  | {
      kind: 'landed'
      dates: DateRange
      /** The daily load after a days-mode resize; otherwise the stored load. On a reassignment the
       * server sets the load for the new resource, so this figure is not sent. */
      hours: number
      /** Whether the daily cap cut the total work short. */
      clamped: boolean
    }

// Pure date and hours rules belong here; DOM hit testing and store commits remain at the gesture boundary. Unexpected computation errors must propagate rather than be swallowed.

/** Preserves days-mode work volume while resizing and reports when the hours cap truncates it. Unmeasurable source or destination spans preserve the stored hours without reporting a clamp. */
export function resolveVolumePreservingHours({
  previousDate,
  next,
  options,
  hoursPerDay,
}: ResolveVolumePreservingHoursInput): { hours: number; clamped: boolean } {
  const oldSpan = countSpanDays(previousDate.startDate, previousDate.endDate, options)
  const newSpan = countSpanDays(next.startDate, next.endDate, options)
  // A source span with no effective work duration must keep its stored hours so resizing cannot silently erase a booking.
  let raw = hoursPerDay
  if (oldSpan !== 0 && newSpan > 0) raw = (hoursPerDay * oldSpan) / newSpan
  // Cap derived daily load because shrinking a volume-preserving span can exceed a real day's limit.
  return { hours: Math.max(0, Math.min(raw, MAX_HOURS_PER_DAY)), clamped: raw > MAX_HOURS_PER_DAY }
}

function resolveRow(
  { resources, companyWorkingDays }: ResolveBookingLandingInput['calendar'],
  resourceId: ID
) {
  const resource = resources.find((candidate) => candidate.id === resourceId)
  if (!resource) return undefined
  return { resource, effectiveWeek: resolveEffectiveWorkingWeek(resource, companyWorkingDays) }
}

function listWorkingDays(effectiveWeek: EffectiveWorkingWeek): Weekday[] {
  return effectiveWeek.kind === 'days' ? effectiveWeek.days : []
}

/**
 * Resolves where a gesture puts a booking. Pure: the drag preview, the drop and the keyboard nudge
 * all act on this result, so none can show or save a landing another refuses.
 *
 * A reassignment keeps the duration its own resource measured, placed in the target's week, and is
 * refused when it would start on a day the target does not work. Time off and closures are left to
 * the server. A move on its own row is never refused. A resource deleted mid-gesture has no week to
 * check, so its own deletion guard decides.
 */
export function resolveBookingLanding({
  allocation,
  gesture: { mode, deltaDays },
  targetResourceId,
  calendar,
  isDays,
}: ResolveBookingLandingInput): BookingLandingResult {
  const isReassignment = targetResourceId !== allocation.resourceId
  // A no-op keeps its stored dates, so a changed working calendar cannot shift the booking.
  if (deltaDays === 0 && !isReassignment) return { kind: 'unchanged' }

  const ignoreWorkingDays = allocation.ignoreWorkingDays ?? false
  const target = resolveRow(calendar, targetResourceId)
  // A resize cannot measure or keep working-day volume in a week with no effective days.
  if (
    mode !== 'move' &&
    target &&
    hasNoEffectiveWorkingDays(target.effectiveWeek, ignoreWorkingDays)
  ) {
    return { kind: 'refused', reason: 'no-effective-days' }
  }

  const source = isReassignment ? resolveRow(calendar, allocation.resourceId) : target
  const options: GestureOptions = {
    ...(target ? { workingDays: listWorkingDays(target.effectiveWeek) } : {}),
    ...(source ? { sourceWorkingDays: listWorkingDays(source.effectiveWeek) } : {}),
    ignoreWorkingDays,
  }
  const range = { startDate: allocation.startDate, endDate: allocation.endDate }
  const dates = applyGesture({ mode, range, deltaDays, options })
  if (
    isReassignment &&
    target &&
    resolvePlacementBlockReason({
      ...target,
      date: dates.startDate,
      ignoreWorkingDays,
      timeOff: 'ignored',
      closures: 'ignored',
    })
  ) {
    return { kind: 'refused', reason: 'non-working-start' }
  }

  const { hoursPerDay } = allocation
  const load =
    isDays && mode !== 'move'
      ? resolveVolumePreservingHours({ previousDate: range, next: dates, options, hoursPerDay })
      : { hours: hoursPerDay, clamped: false }
  return { kind: 'landed', dates, ...load }
}
