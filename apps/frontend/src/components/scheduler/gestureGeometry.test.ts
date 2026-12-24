import { describe, it, expect } from 'vitest'
import { listDaysISO } from '@capacitylens/shared/lib/dateMath'
import type { DragMode } from '@/lib/gestureMath'
import { makeAllocation, makeBar, makeResource, WORKDAYS } from '@/test/fixtures'
import { resolveBookingLanding } from './allocationDrag'
import { buildColumnGeometry } from './columnGeometry'
import type { ColumnGeometry } from './columnGeometry'
import { buildGesturePreviewGeometry } from './gestureGeometry'

interface PreviewInput {
  startDate: string
  endDate: string
  ignoreWorkingDays: boolean
  mode: DragMode
  deltaDays: number
  geometry: ColumnGeometry
}

// Runs the same date-then-pixel steps the gesture view model uses for one preview frame.
function previewPixels(input: PreviewInput): { left: number; width: number } {
  const allocation = makeAllocation({
    startDate: input.startDate,
    endDate: input.endDate,
    ignoreWorkingDays: input.ignoreWorkingDays,
  })
  const landing = resolveBookingLanding({
    allocation,
    gesture: { mode: input.mode, deltaDays: input.deltaDays },
    targetResourceId: allocation.resourceId,
    calendar: { resources: [makeResource()], companyWorkingDays: WORKDAYS },
    isDays: false,
  })
  if (landing.kind !== 'landed') throw new Error(`Expected a landing, got ${landing.kind}`)
  const { left, width } = buildGesturePreviewGeometry(makeBar({ allocation }), input.geometry, {
    mode: input.mode,
    deltaDays: input.deltaDays,
    deltaY: 0,
    dates: landing.dates,
  })
  return { left, width }
}

describe('gesture preview geometry', () => {
  const geom = buildColumnGeometry(listDaysISO('2026-06-01', '2026-06-30'), 20, {
    minimiseWeekends: false,
    weekendWidth: 12,
  })

  it('places a calendar-day move at the snapped start and keeps its width', () => {
    expect(
      previewPixels({
        startDate: '2026-06-01',
        endDate: '2026-06-04',
        ignoreWorkingDays: true,
        mode: 'move',
        deltaDays: 2,
        geometry: geom,
      })
    ).toEqual({ left: 2 * 20, width: 4 * 20 })
  })

  it('applies the working week, so a weekend-aware move differs from a calendar-day move', () => {
    // Snapped geometry must honour working-calendar options so previews match committed ranges across a weekend.
    const move = {
      startDate: '2026-06-04',
      endDate: '2026-06-05',
      mode: 'move' as const,
      deltaDays: 1,
      geometry: geom,
    }
    const naive = previewPixels({ ...move, ignoreWorkingDays: true })
    const weekendAware = previewPixels({ ...move, ignoreWorkingDays: false })

    expect(naive).toEqual({ left: 4 * 20, width: 2 * 20 })
    expect(weekendAware).not.toEqual(naive)
  })

  it('keeps the preview pixel-identical to the committed range across a narrow weekend', () => {
    // Narrow-weekend geometry must measure each real column so a range crossing the weekend cannot use uniform day widths.
    const narrow = buildColumnGeometry(listDaysISO('2026-06-01', '2026-06-30'), 20, {
      minimiseWeekends: true,
      weekendWidth: 8,
    })
    const committed = {
      left: narrow.getDateX('2026-06-05'),
      width: narrow.getDatesWidth('2026-06-05', '2026-06-08'),
    }

    const preview = previewPixels({
      startDate: '2026-06-05',
      endDate: '2026-06-05',
      ignoreWorkingDays: false,
      mode: 'resize-end',
      deltaDays: 1,
      geometry: narrow,
    })

    expect(preview).toEqual(committed)
    expect(preview.width).toBe(56)
  })
})
