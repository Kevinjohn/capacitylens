import { loadPlanningData } from '@/test/fixtures'
import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest'
import { cleanup, fireEvent, screen } from '@testing-library/react'
import { ResourceLane } from './ResourceLane'
import { buildColumnGeometry } from './columnGeometry'
import type { BarLayout, DayState, TimeOffBlock } from './schedulerModel'
import { useStore } from '@/store/useStore'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import { renderWithOwnerAndTooltip, renderWithTooltip as render } from '@/test/schedulerTestKit'

beforeEach(() => {
  loadPlanningData(createEmptyAppData())
  useStore.getState().clearFilters()
})

afterEach(() => {
  vi.restoreAllMocks()
})

const DAYS: [string, string, string] = ['2026-06-01', '2026-06-02', '2026-06-03']
const GEOM = buildColumnGeometry(DAYS, 48, { minimiseWeekends: false, weekendWidth: 22 })
const COARSE_GEOM = buildColumnGeometry(DAYS, 17, { minimiseWeekends: false, weekendWidth: 22 })

const dayState = (overrides: Partial<DayState> = {}): DayState => ({
  over: false,
  timeOffConflict: false,
  unavailable: false,
  partialCapacity: false,
  creationBlocked: false,
  hasTimeOff: false,
  ...overrides,
})

const DAY_STATES: DayState[] = [
  dayState({ unavailable: true, hasTimeOff: true }),
  dayState({ over: true, partialCapacity: true, hasTimeOff: true }),
  dayState(),
]

const TIME_OFF_BLOCKS: TimeOffBlock[] = [{ id: 'to1', x: 0, width: 96, label: 'Holiday' }]

const makeBar = (): BarLayout => ({
  allocation: {
    ...NULLABLE_FIELDS.allocations,
    id: 'alloc1',
    companyId: 'acct-test',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    resourceId: 'r1',
    activityId: 't1',
    startDate: '2026-06-01',
    endDate: '2026-06-02',
    hoursPerDay: 8,
    status: 'confirmed',
  },
  x: 0,
  width: 96,
  top: 6,
  color: '#2563eb',
  label: 'My Activity',
  external: false,
})

function makeLaneProps(
  overrides: Partial<Parameters<typeof ResourceLane>[0]> = {}
): Parameters<typeof ResourceLane>[0] {
  return {
    resourceId: 'r1',
    days: DAYS,
    dayStates: DAY_STATES,
    timeOff: TIME_OFF_BLOCKS,
    todayX: 48,
    geom: GEOM,
    rowHeight: 52,
    barTop: 10,
    bars: [makeBar()],
    placeholder: false,
    weekStartsOn: 1,
    onEdit: vi.fn(),
    onDraw: vi.fn(),
    ...overrides,
  }
}

function renderLane(overrides: Partial<Parameters<typeof ResourceLane>[0]> = {}) {
  return render(<ResourceLane {...makeLaneProps(overrides)} />)
}

describe('ResourceLane', () => {
  it('renders unavailable, half-day, time-off and allocation elements', () => {
    renderLane()
    expect(screen.getByTestId('unavailable-day')).toBeInTheDocument()
    const halfDay = screen.getByTestId('half-day')
    expect(halfDay).toHaveClass('bottom-0', 'h-1/2', 'bg-weekend', 'pointer-events-none')
    expect(screen.getAllByText('Holiday').length).toBeGreaterThan(0)
    expect(screen.getByTestId('allocation-bar')).toHaveTextContent('My Activity')
  })

  it('omits half-day tint at coarse zoom and shows over-capacity marker', () => {
    renderLane({ geom: COARSE_GEOM })
    expect(screen.queryByTestId('half-day')).not.toBeInTheDocument()

    cleanup()
    renderLane({ timeOff: [], dayStates: DAY_STATES.map((s) => ({ ...s, hasTimeOff: false })) })
    expect(screen.getByTestId('over-marker')).toHaveClass('bg-danger-cell')
  })
  it.each([
    // With capture, the bookings a draw passes over would no longer show their details.
    { gesture: 'draw', target: 'resource-lane', captured: false },
    { gesture: 'drag', target: 'allocation-bar', captured: true },
  ])('sets pointer capture to $captured for a $gesture', ({ target, captured }) => {
    const dayStates = DAYS.map(() => dayState())
    renderWithOwnerAndTooltip(<ResourceLane {...makeLaneProps({ dayStates, timeOff: [] })} />)
    const pressed = screen.getByTestId(target)
    fireEvent.pointerDown(pressed, { button: 0, pointerId: 1, clientX: 10 })
    expect(pressed.hasPointerCapture(1)).toBe(captured)
  })
  it('draws nothing when another button is the last one released', () => {
    const onDraw = vi.fn()
    const dayStates = DAYS.map(() => dayState())
    renderLane({ dayStates, timeOff: [], onDraw })
    const lane = screen.getByTestId('resource-lane')
    fireEvent.pointerDown(lane, { button: 0, pointerId: 1, clientX: 10 })
    fireEvent.pointerMove(document, { pointerId: 1, clientX: 60 })
    expect(screen.getByTestId('draw-preview')).toBeInTheDocument()
    fireEvent.pointerUp(document, { button: 2, pointerId: 1, clientX: 60 })
    expect(screen.queryByTestId('draw-preview')).not.toBeInTheDocument()
    expect(onDraw).not.toHaveBeenCalled()
  })
  it('does not open a booking when a finger taps it during a mouse drag', () => {
    const onEdit = vi.fn()
    renderWithOwnerAndTooltip(<ResourceLane {...makeLaneProps({ onEdit })} />)
    const bar = screen.getByTestId('allocation-bar')
    fireEvent.pointerDown(bar, { button: 0, pointerId: 1, pointerType: 'mouse', clientX: 10 })
    fireEvent.pointerMove(document, { pointerId: 1, clientX: 60 })
    const finger = { button: 0, pointerId: 2, pointerType: 'touch', isPrimary: true, clientX: 10 }
    fireEvent.pointerDown(bar, finger)
    fireEvent.pointerUp(document, finger)
    expect(onEdit).not.toHaveBeenCalled()
  })
  it.each([
    { gesture: 'draw', target: 'resource-lane' },
    { gesture: 'drag', target: 'allocation-bar' },
  ])('leaves no document listener behind when it closes during a $gesture', ({ target }) => {
    const dayStates = DAYS.map(() => dayState())
    const { unmount } = renderWithOwnerAndTooltip(
      <ResourceLane {...makeLaneProps({ dayStates, timeOff: [] })} />
    )
    const added = vi.spyOn(document, 'addEventListener')
    const removed = vi.spyOn(document, 'removeEventListener')
    fireEvent.pointerDown(screen.getByTestId(target), { button: 0, pointerId: 1, clientX: 10 })
    fireEvent.pointerMove(document, { pointerId: 1, clientX: 60 })
    const listeners = added.mock.calls.map(([type, listener]) => ({ type, listener }))
    expect(listeners.map(({ type }) => type)).toContain('pointermove')

    unmount()
    const removals = removed.mock.calls.map(([type, listener]) => ({ type, listener }))
    expect(removals).toEqual(expect.arrayContaining(listeners))
  })
})
