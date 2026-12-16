import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import type { AppData, Resource } from '@capacitylens/shared/types/entities'
import type { CapacityOverviewModel, CapacityOverviewPeriodResult } from './capacityOverviewModel'
import { CapacityOverviewTable } from './CapacityOverviewTable'
import { loadPlanningData, resetStoreWithCompany, makeCompany } from '@/test/fixtures'
import { useStore } from '@/store/useStore'

const resource = (id: string, kind: Resource['kind'] = 'person'): Resource => ({
  ...NULLABLE_FIELDS.resources,
  id,
  companyId: 'company',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  kind,
  name: kind === 'placeholder' ? '' : id,
  jobTitle: 'Designer',
  employmentType: 'permanent',
  engagement: 'studio',
  workingHoursPerDay: 8,
  workingDays: [1, 2, 3, 4, 5],
  halfDays: [],
  color: '#2563eb',
  isFavourite: false,
})

const periods = [
  { index: 0, key: 'this-week', start: '2026-09-10', end: '2026-09-13', partial: true },
  { index: 1, key: 'next-week', start: '2026-09-14', end: '2026-09-20', partial: false },
  { index: 2, key: 'week-3', start: '2026-09-21', end: '2026-09-27', partial: false },
  { index: 3, key: 'week-4', start: '2026-09-28', end: '2026-10-04', partial: false },
] as const

function period(
  index: number,
  values: Partial<CapacityOverviewPeriodResult>
): CapacityOverviewPeriodResult {
  const overviewPeriod = periods[index]
  if (!overviewPeriod) throw new Error(`Missing test period ${index}`)
  return {
    period: overviewPeriod,
    availableHours: 40,
    freeHours: 40,
    overHours: 0,
    tentativeHours: 0,
    freeDays: 5,
    overDays: 0,
    tentativeDays: 0,
    unassignedDemandHours: 0,
    unassignedDemandDays: 0,
    state: 'available',
    ...values,
  }
}

const clarkKent = { ...resource('Clark Kent'), avatarUrl: 'https://images.example/clark.png' }
const placeholderSlot = resource('slot', 'placeholder')
const data: AppData = { ...createEmptyAppData(), resources: [clarkKent, placeholderSlot] }

const model: CapacityOverviewModel = {
  measured: true,
  periods: [...periods],
  groups: [
    {
      key: 'design',
      title: 'Design',
      rows: [
        {
          resource: clarkKent,
          periods: [
            period(0, { freeHours: 12, freeDays: 1.5, tentativeHours: 8, tentativeDays: 1 }),
            period(1, { state: 'fully-booked', freeHours: 0, freeDays: 0 }),
            period(2, { state: 'unavailable', availableHours: 0, freeHours: 0, freeDays: 0 }),
            period(3, { availableHours: 32, freeHours: 32, freeDays: 4 }),
          ],
        },
      ],
    },
  ],
}

afterEach(() => {
  cleanup()
  return resetStoreWithCompany()
})

describe('CapacityOverviewTable', () => {
  it('renders discipline groups, people and updates headers when company date style changes', async () => {
    await resetStoreWithCompany('company')
    loadPlanningData({
      ...data,
      companies: [makeCompany({ id: 'company', dateStyle: 'day-month' })],
    })
    await useStore.getState().refreshPlanning()

    render(
      <CapacityOverviewTable
        model={model}
        horizon="4-weeks"
        data={data}
        includeTentative
        hasAvailability={false}
        showTotals={false}
        capacityDisplayMode="ledger"
        onHorizonChange={vi.fn()}
        onIncludeTentativeChange={vi.fn()}
        onHasAvailabilityChange={vi.fn()}
        onShowTotalsChange={vi.fn()}
        onCapacityDisplayModeChange={vi.fn()}
      />
    )

    expect(screen.getByText('Design')).toBeInTheDocument()
    expect(screen.getByText('Clark Kent')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /10 – 13 Sep/ })).toBeInTheDocument()

    await act(async () => {
      await useStore.getState().updateCompany('company', { dateStyle: 'month-day' })
    })
    expect(screen.getByRole('columnheader', { name: /Sep 10 – 13/ })).toBeInTheDocument()
  })
})
