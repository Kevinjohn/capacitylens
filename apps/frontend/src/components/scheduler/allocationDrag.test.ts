import { describe, it, expect } from 'vitest'
import { resolveBookingLanding, resolveVolumePreservingHours } from './allocationDrag'
import type { DateRange } from '@/lib/gestureMath'
import type { Allocation, Weekday } from '@capacitylens/shared/types/entities'
import { makeResource, WORKDAYS } from '@/test/fixtures'

// The pure landing suite covers invalid spans, clamping, no-op moves, refusals and working-calendar placement independently of pointer events.

const IGNORE = { ignoreWorkingDays: true }
const range = (startDate: string, endDate: string): DateRange => ({ startDate, endDate })

describe('volumePreservingHoursClamped', () => {
  it('rescales hours inversely with the span (volume held constant)', () => {
    expect(
      resolveVolumePreservingHours({
        previousDate: range('2026-06-01', '2026-06-04'),
        next: range('2026-06-01', '2026-06-02'),
        options: IGNORE,
        hoursPerDay: 6,
      }).hours
    ).toBe(12)
  })

  it('clamps the result to MAX_HOURS_PER_DAY (24)', () => {
    expect(
      resolveVolumePreservingHours({
        previousDate: range('2026-06-01', '2026-06-25'),
        next: range('2026-06-01', '2026-06-01'),
        options: IGNORE,
        hoursPerDay: 6,
      }).hours
    ).toBe(24)
  })

  it('returns the original hours when the new span is zero (divide-by-zero guard)', () => {
    expect(
      resolveVolumePreservingHours({
        previousDate: range('2026-06-01', '2026-06-04'),
        next: range('2026-06-02', '2026-06-01'),
        options: IGNORE,
        hoursPerDay: 6,
      }).hours
    ).toBe(6)
  })

  // Report clamped only when the hours cap truncates work volume so gesture callers can surface a persistent warning.
  it('flags clamped=true when the raw derived hours exceed MAX_HOURS_PER_DAY (24)', () => {
    expect(
      resolveVolumePreservingHours({
        previousDate: range('2026-06-01', '2026-06-25'),
        next: range('2026-06-01', '2026-06-01'),
        options: IGNORE,
        hoursPerDay: 6,
      })
    ).toEqual({ hours: 24, clamped: true })
  })
})

describe('volumePreservingHoursClamped edge cases', () => {
  it('reports clamped=false for an in-range resize (no truncation)', () => {
    expect(
      resolveVolumePreservingHours({
        previousDate: range('2026-06-01', '2026-06-04'),
        next: range('2026-06-01', '2026-06-02'),
        options: IGNORE,
        hoursPerDay: 6,
      })
    ).toEqual({ hours: 12, clamped: false })
  })

  it('reports clamped=false at exactly the cap (24 is allowed, only > caps)', () => {
    expect(
      resolveVolumePreservingHours({
        previousDate: range('2026-06-01', '2026-06-04'),
        next: range('2026-06-01', '2026-06-01'),
        options: IGNORE,
        hoursPerDay: 6,
      })
    ).toEqual({ hours: 24, clamped: false })
  })

  it('reports clamped=false through the divide-by-zero guard (original hours, no clamp)', () => {
    expect(
      resolveVolumePreservingHours({
        previousDate: range('2026-06-01', '2026-06-04'),
        next: range('2026-06-02', '2026-06-01'),
        options: IGNORE,
        hoursPerDay: 6,
      })
    ).toEqual({ hours: 6, clamped: false })
  })

  // A source span with no effective working days has no measurable work volume, so resizing must preserve its stored hours rather than derive zero.
  const WEEKDAYS_ONLY = { workingDays: [1, 2, 3, 4, 5] as Weekday[] }

  it('preserves hoursPerDay verbatim when the OLD span has zero working days (weekend-only allocation)', () => {
    expect(
      resolveVolumePreservingHours({
        previousDate: range('2026-06-06', '2026-06-07'),
        next: range('2026-06-01', '2026-06-04'),
        options: WEEKDAYS_ONLY,
        hoursPerDay: 6,
      })
    ).toEqual({ hours: 6, clamped: false })
  })

  it('does not zero hours when a zero-working-day old span is resized onto weekdays', () => {
    // Resize-end drags a Sat-only allocation forward onto a full working week, the derived hours
    // must stay the stored value, not collapse to 0 just because oldSpan/newSpan would otherwise
    // divide out to nothing.
    const { hours, clamped } = resolveVolumePreservingHours({
      previousDate: range('2026-06-06', '2026-06-06'),
      next: range('2026-06-06', '2026-06-12'),
      options: WEEKDAYS_ONLY,
      hoursPerDay: 8,
    })
    expect(hours).toBe(8)
    expect(clamped).toBe(false)
  })
})

const RESOURCES = [
  makeResource({ id: 'person' }),
  makeResource({ id: 'midweek', workingDays: [2, 3, 4] }),
  makeResource({ id: 'no-days', workingDays: [] }),
]

type LandingInput = Parameters<typeof resolveBookingLanding>[0]

// A calendar-day booking on its own row in days mode; each test changes only what it is about.
function resolveLanding({
  allocation,
  ...input
}: Partial<Omit<LandingInput, 'allocation'>> &
  Pick<LandingInput, 'gesture'> & { allocation?: Partial<Allocation> }) {
  const booking = {
    resourceId: 'person',
    ...range('2026-06-01', '2026-06-04'),
    hoursPerDay: 6,
    ignoreWorkingDays: true,
    ...allocation,
  }
  return resolveBookingLanding({
    allocation: booking,
    targetResourceId: booking.resourceId,
    calendar: { resources: RESOURCES, companyWorkingDays: WORKDAYS },
    isDays: true,
    ...input,
  })
}

const landed = (dates: DateRange, hours: number, clamped = false) => ({
  kind: 'landed',
  dates,
  hours,
  clamped,
})

describe('resolveBookingLanding dates', () => {
  it('leaves a zero-delta gesture on the same row unchanged', () => {
    for (const mode of ['move', 'resize-start', 'resize-end'] as const) {
      // The range would be normalised, and the over-cap hours cut, if the gesture were resolved.
      const allocation = {
        ...range('2026-06-05', '2026-06-07'),
        hoursPerDay: 30,
        ignoreWorkingDays: false,
      }
      expect(resolveLanding({ allocation, gesture: { mode, deltaDays: 0 } })).toEqual({
        kind: 'unchanged',
      })
    }
  })

  it('keeps calendar dates and hours for a zero-delta reassignment', () => {
    expect(
      resolveLanding({ gesture: { mode: 'move', deltaDays: 0 }, targetResourceId: 'midweek' })
    ).toEqual(landed(range('2026-06-01', '2026-06-04'), 6))
  })

  it('normalises a zero-horizontal reassignment against the target working week', () => {
    expect(
      resolveLanding({
        allocation: { ...range('2026-06-04', '2026-06-07'), ignoreWorkingDays: false },
        gesture: { mode: 'move', deltaDays: 0 },
        targetResourceId: 'midweek',
        isDays: false,
      })
    ).toEqual(landed(range('2026-06-04', '2026-06-09'), 6))
  })

  it("carries the origin's working-day duration into the target week on a reassign", () => {
    expect(
      resolveLanding({
        allocation: {
          ...range('2026-08-13', '2026-08-18'),
          resourceId: 'midweek',
          ignoreWorkingDays: false,
        },
        gesture: { mode: 'move', deltaDays: 0 },
        targetResourceId: 'person',
      })
    ).toEqual(landed(range('2026-08-13', '2026-08-14'), 6))
  })
})

describe('resolveBookingLanding refusals', () => {
  const allocation = { ...range('2026-06-05', '2026-06-05'), ignoreWorkingDays: false }

  it("refuses a start on the target person's non-working day", () => {
    const input = { gesture: { mode: 'move', deltaDays: 0 } as const, targetResourceId: 'midweek' }
    expect(resolveLanding({ ...input, allocation })).toEqual({
      kind: 'refused',
      reason: 'non-working-start',
    })
    expect(
      resolveLanding({ ...input, allocation: { ...allocation, ignoreWorkingDays: true } })
    ).toEqual(landed(range('2026-06-05', '2026-06-05'), 6))
  })

  it('refuses a resize only when the week has no effective days and the booking respects it', () => {
    const gesture = { mode: 'resize-end', deltaDays: 1 } as const
    const collapsed = { ...allocation, resourceId: 'no-days' }
    expect(resolveLanding({ allocation: collapsed, gesture })).toEqual({
      kind: 'refused',
      reason: 'no-effective-days',
    })
    expect(resolveLanding({ allocation, gesture })).toMatchObject({ kind: 'landed' })
    expect(
      resolveLanding({ allocation: { ...collapsed, ignoreWorkingDays: true }, gesture })
    ).toMatchObject({ kind: 'landed' })
  })

  it('does not refuse a resource deleted during the gesture', () => {
    const calendar = { resources: [], companyWorkingDays: WORKDAYS }
    expect(
      resolveLanding({ allocation, calendar, gesture: { mode: 'resize-end', deltaDays: 1 } })
    ).toMatchObject({ kind: 'landed' })
    expect(
      resolveLanding({
        allocation: { ...allocation, ...range('2026-06-06', '2026-06-06') },
        calendar,
        gesture: { mode: 'move', deltaDays: 0 },
        targetResourceId: 'deleted',
      })
    ).toEqual(landed(range('2026-06-06', '2026-06-06'), 6))
  })
})

describe('resolveBookingLanding hours', () => {
  it('keeps hours unchanged for a move (only a resize rescales)', () => {
    expect(resolveLanding({ gesture: { mode: 'move', deltaDays: 2 } })).toEqual(
      landed(range('2026-06-03', '2026-06-06'), 6)
    )
  })

  it('rescales hours for a days-mode resize that changes the span', () => {
    expect(resolveLanding({ gesture: { mode: 'resize-end', deltaDays: -2 } })).toEqual(
      landed(range('2026-06-01', '2026-06-02'), 12)
    )
  })

  it('does not rescale hours when not in days mode', () => {
    expect(
      resolveLanding({ gesture: { mode: 'resize-end', deltaDays: -2 }, isDays: false })
    ).toEqual(landed(range('2026-06-01', '2026-06-02'), 6))
  })

  it('flags clamped on a days-mode resize that drives hours past the cap', () => {
    expect(
      resolveLanding({
        allocation: { hoursPerDay: 12 },
        gesture: { mode: 'resize-end', deltaDays: -3 },
      })
    ).toEqual(landed(range('2026-06-01', '2026-06-01'), 24, true))
  })

  // An over-cap value distinguishes a move that keeps its stored hours from one that entered the
  // rescaling path, even when the spans are equal.
  it('never caps the hours of a move', () => {
    expect(
      resolveLanding({
        allocation: { hoursPerDay: 30 },
        gesture: { mode: 'move', deltaDays: 2 },
      })
    ).toEqual(landed(range('2026-06-03', '2026-06-06'), 30))
  })
})
