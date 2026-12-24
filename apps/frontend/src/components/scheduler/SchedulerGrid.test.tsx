import { describe, it, expect, afterEach, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import { SchedulerGrid } from './SchedulerGrid'
import { useStore } from '@/store/useStore'
import {
  DEFAULT_COMPANY_ID,
  makeClosure,
  makeResource,
  makeTimeOff,
  resetStoreWithData,
} from '@/test/fixtures'
import { schedulerDataset } from '@/test/schedulerTestKit'
import { LAYOUT } from './layout'
import { OwnerPermissions } from '@/test/ownerPermissions'

function OwnerRouter({ children }: { children: ReactNode }) {
  return (
    <OwnerPermissions>
      <MemoryRouter>{children}</MemoryRouter>
    </OwnerPermissions>
  )
}

const ACC = DEFAULT_COMPANY_ID

function renderGrid() {
  return render(<SchedulerGrid />, { wrapper: OwnerRouter })
}

beforeEach(async () => {
  await resetStoreWithData(
    schedulerDataset({
      resources: [
        makeResource({ companyId: ACC, disciplineId: 'd1', name: 'Bruce', color: '#111' }),
      ],
      timeOff: [
        makeTimeOff({
          id: 'to1',
          companyId: ACC,
          resourceId: 'r1',
          startDate: '2026-06-04',
          endDate: '2026-06-05',
          type: 'holiday',
        }),
      ],
      closures: [
        makeClosure({
          id: 'cl1',
          companyId: ACC,
          name: 'Studio closure',
          startDate: '2026-06-03',
          endDate: '2026-06-03',
        }),
      ],
    }),
    ACC
  )
  useStore.getState().setOriginDate('2026-06-01')
  useStore.getState().setZoom(1)
  useStore.getState().setDrawMode('work')
  useStore.getState().setUtilisationPref({ key: 'showTotal', value: true })
  useStore.getState().clearFilters()
  useStore.setState((st) => ({ ui: { ...st.ui, collapsedGroups: [], scrollToResource: null } }))
})

describe('SchedulerGrid', () => {
  it('renders resource rows, positioned allocation bars, time-off blocks and company closures', () => {
    renderGrid()

    expect(screen.getByText('Bruce')).toBeInTheDocument()

    const bar = screen.getByTestId('allocation-bar')
    expect(bar.style.left).toBe(`${LAYOUT.barInset}px`)
    expect(Number.parseInt(bar.style.width, 10)).toBeGreaterThan(0)
    expect(bar).toHaveAttribute('data-status', 'confirmed')
    expect(screen.getAllByText('Holiday').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Studio closure').length).toBeGreaterThan(0)
  })

  it('names the resource column when total utilisation is hidden', () => {
    useStore.getState().setUtilisationPref({ key: 'showTotal', value: false })
    renderGrid()

    expect(screen.getByRole('columnheader', { name: 'Resources' })).toHaveAttribute(
      'aria-colindex',
      '1'
    )
    expect(screen.queryByTestId('overall-utilisation')).not.toBeInTheDocument()
  })

  it('shows an empty-state call to action when no resources exist', async () => {
    await resetStoreWithData(schedulerDataset({ resources: [], allocations: [] }), ACC)
    renderGrid()

    expect(screen.getByRole('button', { name: /Resources/i })).toBeInTheDocument()
  })
})

describe('drawing on a lane', () => {
  // Equal columns let a day number stand for its position.
  beforeEach(() => useStore.getState().setMinimiseWeekends(false))
  afterEach(() => useStore.getState().setMinimiseWeekends(true))

  // The fixture's booking covers 1 and 2 June, so its drawn width gives the day width.
  function readDayWidth() {
    const { width } = screen.getByTestId('allocation-bar').style
    return (Number.parseFloat(width) + LAYOUT.barInset * 2) / 2
  }

  /** Draws right to left, so the lane accepts the first day and the grid judges the last. */
  function drawBack(from: number, to: number) {
    const lane = document.querySelector('[data-resource-id="r1"]')
    if (!lane) throw new Error('The fixture must render the r1 lane.')
    const pointerAt = (day: number) => ({
      button: 0,
      pointerId: 1,
      clientX: (day - 0.5) * readDayWidth(),
    })
    fireEvent.pointerDown(lane, pointerAt(from))
    fireEvent.pointerMove(document, pointerAt(to))
    fireEvent.pointerUp(document, pointerAt(to))
  }

  /** Opens and closes the form, so its lazy module is loaded and a wrong opening shows at once. */
  async function openAndClose(day: number) {
    drawBack(8, day)
    const dialog = await screen.findByRole('dialog')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  }

  it('opens the booking form for an open start, and not on a blocked one', async () => {
    renderGrid()
    await openAndClose(2)
    for (const blocked of [
      { day: 6, reason: 'a weekend' },
      { day: 4, reason: 'time off' },
      { day: 3, reason: 'a closure' },
    ]) {
      drawBack(8, blocked.day)
      expect(screen.queryByRole('dialog'), blocked.reason).not.toBeInTheDocument()
    }
  })

  it('ignores closures in Time off mode, but not the working week', async () => {
    useStore.getState().setDrawMode('timeOff')
    renderGrid()
    // 3 June is a closure.
    await openAndClose(3)
    drawBack(8, 6)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
