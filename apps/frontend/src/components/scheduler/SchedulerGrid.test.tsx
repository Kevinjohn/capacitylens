import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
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
