import { describe, it, expect, beforeEach, vi } from 'vitest'
import { memo } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { useStore } from '@/store/useStore'
import { resetStoreWithData, DEFAULT_COMPANY_ID, makeAllocation } from '@/test/fixtures'
import { schedulerDataset } from '@/test/schedulerTestKit'
import { ResourceLane } from './ResourceLane'
import { buildColumnGeometry } from './columnGeometry'

// A draw-mode toggle updates the bars layer's inert state without rerendering memoized AllocationBar children. The fixture keeps the real grid and lane boundaries and replaces only the leaf bar with a render counter; it tests callback stability, not every possible geometry invalidation.
const barRenderCount = vi.fn()
vi.mock('./AllocationBar', () => ({
  AllocationBar: memo(function AllocationBarSpy({ bar }: { bar: { allocation: { id: string } } }) {
    barRenderCount()
    return <div data-testid="allocation-bar" data-alloc-id={bar.allocation.id} />
  }),
}))

const ACC = DEFAULT_COMPANY_ID

function dataset() {
  return schedulerDataset({
    allocations: [
      makeAllocation({ companyId: ACC }),
      makeAllocation({ id: 'a2', companyId: ACC, startDate: '2026-06-04', endDate: '2026-06-05' }),
    ],
  })
}

beforeEach(async () => {
  barRenderCount.mockClear()
  await resetStoreWithData(dataset(), ACC)
  useStore.getState().setOriginDate('2026-06-01')
  useStore.getState().setZoom(1)
  useStore.getState().setDrawMode('work')
  useStore.getState().clearFilters()
  useStore.setState((st) => ({ ui: { ...st.ui, collapsedGroups: [] } }))
})

describe('draw-mode toggle does not re-render allocation bars', () => {
  it('toggling to Time off re-renders only the BarsLayer (inert) — the bars bail', async () => {
    const { SchedulerGrid } = await import('./SchedulerGrid')
    // The scheduler uses router navigation, so render the fixture inside a Router.
    render(<SchedulerGrid />, { wrapper: MemoryRouter })

    expect(screen.getAllByTestId('allocation-bar')).toHaveLength(2)
    const beforeToggle = barRenderCount.mock.calls.length
    expect(beforeToggle).toBeGreaterThan(0)

    act(() => {
      useStore.getState().setDrawMode('timeOff')
    })

    expect(barRenderCount.mock.calls.length).toBe(beforeToggle)

    const bar = screen.getAllByTestId('allocation-bar')[0]
    expect(bar).toBeDefined()
    if (!bar) throw new Error('Expected the allocation bar to render.')
    const barsLayer = bar.parentElement
    expect(barsLayer).not.toBeNull()
    if (!barsLayer) throw new Error('Expected the allocation bar container to render.')
    expect(barsLayer).toHaveAttribute('inert')

    act(() => {
      useStore.getState().setDrawMode('work')
    })
    expect(barRenderCount.mock.calls.length).toBe(beforeToggle)
    expect(barsLayer).not.toHaveAttribute('inert')
  })
})

describe('in-progress lane draw', () => {
  const days = ['2026-06-01', '2026-06-02']
  const geometryOptions = { minimiseWeekends: false, weekendWidth: 22 }
  const geom = buildColumnGeometry(days, 48, geometryOptions)

  it.each([
    ['the visible dates shift', { days: ['2026-06-08', '2026-06-09'] }],
    ['the geometry changes', { geom: buildColumnGeometry(days, 24, geometryOptions) }],
    ['the resource changes', { resourceId: 'clark-kent' }],
  ])('clears the draw ghost when %s before any further pointer events', (_, changes) => {
    const onDraw = vi.fn()
    const props: Parameters<typeof ResourceLane>[0] = {
      resourceId: 'bruce-wayne',
      days,
      geom,
      dayStates: days.map(() => ({
        over: false,
        timeOffConflict: false,
        unavailable: false,
        partialCapacity: false,
        creationBlocked: false,
        hasTimeOff: false,
      })),
      timeOff: [],
      todayX: null,
      rowHeight: 52,
      barTop: 10,
      bars: [],
      placeholder: false,
      weekStartsOn: 1,
      onDraw,
    }
    const { rerender } = render(<ResourceLane {...props} />)
    const lane = screen.getByTestId('resource-lane')

    fireEvent.pointerDown(lane, { clientX: 10, button: 0, pointerId: 1 })
    fireEvent.pointerMove(document, { clientX: 65, pointerId: 1 })
    const ghost = lane.querySelector('.border-brand')
    expect(ghost).toBeInTheDocument()

    rerender(<ResourceLane {...props} {...changes} />)

    expect(screen.getByTestId('resource-lane')).toBe(lane)
    expect(ghost).not.toBeInTheDocument()
    expect(lane.querySelector('.border-brand')).toBeNull()

    fireEvent.pointerUp(document, { clientX: 65, button: 0, pointerId: 1 })
    expect(onDraw).not.toHaveBeenCalled()

    fireEvent.pointerDown(lane, { clientX: 10, button: 0, pointerId: 2 })
    expect(lane.querySelector('.border-brand')).toBeInTheDocument()
    fireEvent.pointerUp(document, { clientX: 10, button: 0, pointerId: 2 })
    expect(onDraw).toHaveBeenCalledTimes(1)
  })
})
