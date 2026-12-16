import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, screen, fireEvent } from '@testing-library/react'
import { AllocationBar } from './AllocationBar'
import type { BarLayout } from './schedulerModel'
import { useStore } from '@/store/useStore'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import type { Allocation } from '@capacitylens/shared/types/entities'
import {
  makeCompany,
  makeAllocation as makeAllocationBase,
  makeBar as makeBarBase,
  resetStoreWithData,
} from '@/test/fixtures'
import { renderWithOwnerAndTooltip as render, GEOM, indexAtClientX } from '@/test/schedulerTestKit'

beforeEach(async () => {
  await resetStoreWithData(
    { ...createEmptyAppData(), companies: [makeCompany({ id: 'acct-test' })] },
    'acct-test'
  )
  useStore.getState().clearFilters()
  useStore.getState().setBarLabelPref({ key: 'showClient', value: true })
  useStore.getState().setBarLabelPref({ key: 'showProject', value: true })
})

function makeAllocation(overrides: Partial<Allocation> = {}): Allocation {
  return makeAllocationBase({
    id: 'alloc-1',
    companyId: 'acct-test',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    resourceId: 'res-1',
    activityId: 'activity-1',
    startDate: '2026-06-01',
    endDate: '2026-06-07',
    ...overrides,
  })
}

function makeBar(allocation: Allocation, labelOverride?: string): BarLayout {
  return makeBarBase({
    allocation,
    width: 336,
    color: '#ec4899',
    label: labelOverride ?? 'My Activity',
  })
}

describe('AllocationBar', () => {
  it('renders label, hours, status and opens edit on keyboard Enter', () => {
    const allocation = makeAllocation()
    const onEdit = vi.fn()
    render(
      <AllocationBar
        bar={makeBar(allocation, 'Sprint Planning')}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
        onEdit={onEdit}
      />
    )

    const bar = screen.getByTestId('allocation-bar')
    expect(bar).toHaveAttribute('data-status', 'confirmed')
    expect(bar).toHaveTextContent('Sprint Planning')
    expect(bar).toHaveTextContent('8h')

    fireEvent.keyDown(bar, { key: 'Enter' })
    expect(onEdit).toHaveBeenCalledWith(allocation.id)
  })

  it('marks pending allocations busy and non-interactive', () => {
    render(
      <AllocationBar
        bar={{ ...makeBar(makeAllocation()), isPending: true }}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
      />
    )

    const bar = screen.getByTestId('allocation-bar')
    expect(bar).toHaveAttribute('data-pending', 'true')
    expect(bar).toHaveAttribute('aria-busy', 'true')
    expect(bar).toHaveClass('opacity-80', 'pointer-events-none')
  })

  it('updates its accessible name when company date style changes', async () => {
    await resetStoreWithData(
      {
        ...createEmptyAppData(),
        companies: [makeCompany({ id: 'acct-test', dateStyle: 'day-month' })],
      },
      'acct-test'
    )
    render(
      <AllocationBar
        bar={makeBar(makeAllocation())}
        geom={GEOM}
        indexAtClientX={indexAtClientX}
        onEdit={vi.fn()}
      />
    )
    const bar = screen.getByTestId('allocation-bar')
    expect(bar).toHaveAccessibleName(/1 Jun to 7 Jun/)

    await act(async () => {
      await useStore.getState().updateCompany('acct-test', { dateStyle: 'month-day' })
    })
    expect(bar).toHaveAccessibleName(/Jun 1 to Jun 7/)
  })
})
