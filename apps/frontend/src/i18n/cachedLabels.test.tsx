import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { compilePseudoLocaleI18n } from '@/test/pseudoLocaleI18n'

// Rows stay the same across the switch, so only the locale can refresh text a view has cached.
describe('text cached by an open view', () => {
  let compiled: Awaited<ReturnType<typeof compilePseudoLocaleI18n>>

  beforeAll(async () => {
    vi.resetModules()
    const { compilePseudoLocaleI18n: compilePseudoLocale } = await import('@/test/pseudoLocaleI18n')
    compiled = await compilePseudoLocale()
    vi.doMock('@/i18n', () => compiled.i18n)
  })

  beforeEach(async () => {
    compiled.i18n.syncLocale('en')
    const { useStore } = await import('@/store/useStore')
    const {
      DEFAULT_COMPANY_ID,
      makeActivity,
      makeCompany,
      makeResource,
      makeTimeOff,
      resetStoreWithData,
    } = await import('@/test/fixtures')
    const { schedulerDataset } = await import('@/test/schedulerTestKit')
    const dataset = schedulerDataset()
    await resetStoreWithData(
      {
        ...dataset,
        companies: [makeCompany({ disciplinesEnabled: false, placeholdersEnabled: true })],
        resources: [
          ...dataset.resources,
          makeResource({ companyId: DEFAULT_COMPANY_ID, id: 'placeholder', kind: 'placeholder' }),
        ],
        activities: [
          ...dataset.activities,
          makeActivity({
            companyId: DEFAULT_COMPANY_ID,
            id: 'orphan',
            name: 'Orphan',
            projectId: 'missing-project',
          }),
        ],
        timeOff: [
          makeTimeOff({
            companyId: DEFAULT_COMPANY_ID,
            resourceId: 'missing-resource',
            startDate: '2098-01-01',
            endDate: '2098-01-02',
          }),
        ],
      },
      DEFAULT_COMPANY_ID
    )
    useStore.getState().setOriginDate('2026-06-01')
    useStore.getState().setZoom(4)
    useStore.getState().clearFilters()
  })

  afterAll(async () => {
    vi.doUnmock('@/i18n')
    vi.resetModules()
    document.documentElement.lang = 'en'
    await compiled.cleanup()
  })

  async function renderView(renderRoute: () => ReactNode) {
    const { OwnerPermissions } = await import('@/test/ownerPermissions')
    // Re-renders in place on a switch, as LocalizedRoute does in router.tsx.
    function LocalizedView() {
      compiled.i18n.useLocale()
      return <>{renderRoute()}</>
    }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <OwnerPermissions>
            <LocalizedView />
          </OwnerPermissions>
        </MemoryRouter>
      </QueryClientProvider>
    )
  }

  const switchToFrench = () => act(() => void compiled.i18n.syncLocale('fr'))

  it('refreshes Schedule group headings, booking names and the visible span', async () => {
    const { SchedulerView } = await import('@/components/scheduler/SchedulerView')
    await renderView(() => <SchedulerView />)
    expect(screen.getByText('Resources')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Ferris · Lightning · Wireframes, / })).toBeVisible()

    switchToFrench()

    expect(screen.getByText('[fr] Resources')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /^\[fr\] Ferris · Lightning · Wireframes, / })
    ).toBeVisible()
    expect(screen.getAllByTitle(/\[fr\] 4 weeks/).length).toBeGreaterThan(0)
  })

  it('refreshes Overview group headings and placeholder schedule buttons', async () => {
    const { CapacityOverviewView } =
      await import('@/components/capacity-overview/CapacityOverviewView')
    await renderView(() => <CapacityOverviewView />)
    expect(screen.getByText('Overall')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^View Placeholder — / })).toBeInTheDocument()

    switchToFrench()

    expect(screen.getByText('[fr] Overall')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /^\[fr\] View \[fr\] Placeholder — / })
    ).toBeInTheDocument()
  })

  it('refreshes activity group headings in an open booking dialog', async () => {
    const { AllocationDialog } = await import('@/components/scheduler/AllocationDialog')
    const { makeAllocation } = await import('@/test/fixtures')
    const allocationId = makeAllocation().id
    await renderView(() => (
      <AllocationDialog kind="edit" allocationId={allocationId} onClose={() => {}} />
    ))
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Activity' }), { key: 'ArrowDown' })
    expect(screen.getByRole('group', { name: 'Project-specific' })).toBeInTheDocument()

    switchToFrench()

    expect(screen.getByRole('group', { name: '[fr] Project-specific' })).toBeInTheDocument()
  })

  it('refreshes the stand-in names in Activities and Time off', async () => {
    const { ActivityList } = await import('@/components/activities/ActivityList')
    const { TimeOffList } = await import('@/components/time-off/TimeOffList')
    await renderView(() => (
      <>
        <ActivityList />
        <TimeOffList />
      </>
    ))
    expect(screen.getByText('Unavailable client')).toBeInTheDocument()
    expect(screen.getByText('(unknown)')).toBeInTheDocument()

    switchToFrench()

    expect(screen.getByText('[fr] Unavailable client')).toBeInTheDocument()
    expect(screen.getByText('[fr] (unknown)')).toBeInTheDocument()
  })

  it('refreshes command palette actions', async () => {
    const { CommandPalette } = await import('@/components/CommandPalette')
    const onClose = vi.fn()
    await renderView(() => <CommandPalette onClose={onClose} />)
    expect(screen.getByText('Go to today')).toBeInTheDocument()

    switchToFrench()

    expect(screen.getByText('[fr] Go to today')).toBeInTheDocument()
  })

  it('refreshes the label of an archived project in open forms', async () => {
    const { ActivityForm } = await import('@/components/activities/ActivityForm')
    const { ResourceForm } = await import('@/components/resources/ResourceForm')
    const { makeActivity, makeResource } = await import('@/test/fixtures')
    const activity = makeActivity({ projectId: 'missing-project' })
    const resource = makeResource({ kind: 'placeholder', projectId: 'missing-project' })
    await renderView(() => (
      <>
        <ActivityForm activity={activity} onClose={() => {}} />
        <ResourceForm resource={resource} onClose={() => {}} />
      </>
    ))
    expect(screen.getAllByText('(current, archived)')).toHaveLength(2)

    switchToFrench()

    expect(screen.getAllByText('[fr] (current, archived)')).toHaveLength(2)
  })

  it('refreshes the title of an open placeholder schedule', async () => {
    const { usePersonSchedule } = await import('@/components/person-schedule/usePersonSchedule')
    const { DEFAULT_COMPANY_ID } = await import('@/test/fixtures')
    function ScheduleTitle() {
      const schedule = usePersonSchedule({
        companyId: DEFAULT_COMPANY_ID,
        resourceId: 'placeholder',
      })
      return <p>{schedule.kind === 'available' ? schedule.model.title : schedule.kind}</p>
    }
    await renderView(() => <ScheduleTitle />)
    expect(screen.getByText(/^Placeholder — /)).toBeInTheDocument()

    switchToFrench()

    expect(screen.getByText(/^\[fr\] Placeholder — /)).toBeInTheDocument()
  })
})
