import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import type { ID, ISODate } from '@capacitylens/shared/types/entities'
import {
  DEFAULT_COMPANY_ID,
  makeCompany,
  makeClosure,
  makeTimeOff,
  resetStoreWithData,
} from '@/test/fixtures'
import { schedulerDataset } from '@/test/schedulerTestKit'
import { useStore } from '@/store/useStore'
import { SchedulerGrid } from './SchedulerGrid'
import { OwnerPermissions } from '@/test/ownerPermissions'

function OwnerRouter({ children }: { children: ReactNode }) {
  return (
    <OwnerPermissions>
      <MemoryRouter>{children}</MemoryRouter>
    </OwnerPermissions>
  )
}

vi.mock('./ResourceLane', () => ({
  ResourceLane: ({
    resourceId,
    onDraw,
  }: {
    resourceId: ID
    onDraw?: (resourceId: ID, startDate: ISODate, endDate: ISODate) => void
  }) => (
    <button type="button" onClick={() => onDraw?.(resourceId, '2026-06-03', '2026-06-03')}>
      Draw on 3 June
    </button>
  ),
}))

const ACTIVE_COMPANY_ID = DEFAULT_COMPANY_ID
const INACTIVE_COMPANY_ID = 'a-loft'

// The allocation dialog is lazy: a cold first import under full-suite load outlasts a findBy wait.
beforeAll(async () => {
  await import('./AllocationDialog')
})

beforeEach(async () => {
  await resetStoreWithData(
    schedulerDataset({
      companies: [
        makeCompany({ id: ACTIVE_COMPANY_ID }),
        makeCompany({ id: INACTIVE_COMPANY_ID, name: 'Stark Industries' }),
      ],
      closures: [
        makeClosure({
          companyId: INACTIVE_COMPANY_ID,
          startDate: '2026-06-03',
          endDate: '2026-06-03',
        }),
      ],
    }),
    ACTIVE_COMPANY_ID
  )
  useStore.getState().setDrawMode('work')
  useStore.getState().clearFilters()
  useStore.setState((state) => ({ ui: { ...state.ui, collapsedGroups: [] } }))
})

describe('SchedulerGrid draw check', () => {
  it('opens for the active company when only an inactive company has a closure on the date', async () => {
    render(<SchedulerGrid />, { wrapper: OwnerRouter })

    fireEvent.click(screen.getByRole('button', { name: 'Draw on 3 June' }))

    const dialog = await screen.findByRole('dialog', { name: /new allocation/i })
    expect(within(dialog).getByLabelText('Start Date')).toHaveValue('2026-06-03')
  })

  it('opens over a closure omitted for an invalid date range', async () => {
    const corrupt = makeClosure({
      id: 'closure-corrupt',
      companyId: ACTIVE_COMPANY_ID,
      startDate: '2026-02-30',
      endDate: '2026-06-07',
    })
    useStore.setState((state) => ({
      data: { ...state.data, closures: [...state.data.closures, corrupt] },
    }))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<SchedulerGrid />, { wrapper: OwnerRouter })

    fireEvent.click(screen.getByRole('button', { name: 'Draw on 3 June' }))

    const dialog = await screen.findByRole('dialog', { name: /new allocation/i })
    expect(within(dialog).getByLabelText('Start Date')).toHaveValue('2026-06-03')
    expect(error).toHaveBeenCalledWith(`Scheduler omitted ${corrupt.id}: invalid date range.`)
    error.mockRestore()
  })

  it('opens over time off omitted for an invalid date range', async () => {
    const corrupt = makeTimeOff({
      id: 'time-off-corrupt',
      companyId: ACTIVE_COMPANY_ID,
      startDate: '2026-02-30',
      endDate: '2026-06-07',
    })
    useStore.setState((state) => ({
      data: { ...state.data, timeOff: [...state.data.timeOff, corrupt] },
    }))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<SchedulerGrid />, { wrapper: OwnerRouter })

    fireEvent.click(screen.getByRole('button', { name: 'Draw on 3 June' }))

    const dialog = await screen.findByRole('dialog', { name: /new allocation/i })
    expect(within(dialog).getByLabelText('Start Date')).toHaveValue('2026-06-03')
    expect(error).toHaveBeenCalledWith(`Scheduler omitted ${corrupt.id}: invalid date range.`)
    error.mockRestore()
  })
})
