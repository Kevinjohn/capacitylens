import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { WEEK_SNAP_IDLE_MS } from '@/lib/schedulerConfig'
import { buildWeekAnchor } from '@/store/slices/schedulerSlice'
import { useStore } from '@/store/useStore'
import { useSchedulerViewport } from './useSchedulerViewport'

function Timeline() {
  const ui = { ...useStore.getInitialState().ui, ...buildWeekAnchor('2026-06-01') }
  const { scrollRef, onScroll, geom } = useSchedulerViewport({
    ui,
    minimiseWeekends: true,
    calendarWeekStartsOn: 1,
  })
  return (
    <div
      role="grid"
      ref={scrollRef}
      onScroll={onScroll}
      data-monday={geom.getDateX('2026-06-01')}
    />
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(360)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('still snaps a midweek scroll to Monday when the width stays the same', () => {
  render(<Timeline />)
  const grid = screen.getByRole('grid')
  const monday = grid.scrollLeft
  grid.scrollLeft += 16
  fireEvent.scroll(grid)
  act(() => {
    vi.advanceTimersToNextFrame()
  })
  expect(grid.scrollLeft).toBe(monday + 16)
  act(() => {
    vi.advanceTimersByTime(WEEK_SNAP_IDLE_MS)
  })
  expect(grid.scrollLeft).toBe(monday)
})

it('keeps Monday when a pending week snap fires after widening but before remeasurement', () => {
  let resize: () => void
  vi.stubGlobal(
    'ResizeObserver',
    class extends ResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        super(callback)
        resize = () => callback([], this)
      }
    }
  )
  render(<Timeline />)
  const grid = screen.getByRole('grid')
  expect(grid.scrollLeft).toBe(224)
  fireEvent.scroll(grid)
  act(() => {
    vi.advanceTimersToNextFrame()
  })

  // WebKit clamps the old 1440px content to the remaining scroll range before ResizeObserver runs.
  Object.defineProperty(grid, 'clientWidth', { value: 1248 })
  grid.scrollLeft = 1440 - grid.clientWidth
  act(() => {
    vi.advanceTimersByTime(WEEK_SNAP_IDLE_MS)
  })
  act(() => {
    resize()
    vi.advanceTimersByTime(0)
  })
  expect(grid.scrollLeft).toBe(Number(grid.dataset.monday))
})
