import { loadPlanningData } from '@/test/fixtures'
import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { ResourceLane } from './ResourceLane'
import { buildColumnGeometry } from './columnGeometry'
import type { BarLayout, DayState, TimeOffBlock } from './schedulerModel'
import { useStore } from '@/store/useStore'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import { renderWithTooltip as render } from '@/test/schedulerTestKit'

beforeEach(() => {
  loadPlanningData(createEmptyAppData())
  useStore.getState().clearFilters()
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

function renderLane(overrides: Partial<Parameters<typeof ResourceLane>[0]> = {}) {
  const baseProps: Parameters<typeof ResourceLane>[0] = {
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
  return render(<ResourceLane {...baseProps} />)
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
})
