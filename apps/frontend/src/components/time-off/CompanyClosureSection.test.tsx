import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render as renderTestingLibrary, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PermissionContext } from '@/auth/permissionContext'
import { DEFAULT_COMPANY_ID, resetStoreWithCompany } from '@/test/fixtures'
import { requireCreated } from '@/test/requireCreated'
import { useStore } from '@/store/useStore'
import { CompanyClosureSection } from './CompanyClosureSection'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { queuePlanningPatch } from '@/test/planning/queuePlanningPatch'
import { getStubPlanningTransport } from '@/test/planningTransportHandle'
import { permissionValue } from '@/test/permissionGrants'

const render = (ui: Parameters<typeof renderTestingLibrary>[0]) =>
  renderTestingLibrary(ui, { wrapper: OwnerPermissions })

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-06-03T12:00:00.000Z'))
  await resetStoreWithCompany()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('CompanyClosureSection', () => {
  it('has a labelled empty state and one heading action', () => {
    render(<CompanyClosureSection />)

    expect(screen.getByTestId('company-closures-section')).toHaveAccessibleName('Company closures')
    expect(screen.getByTestId('company-closures-empty')).toHaveTextContent(
      'No company closures planned.'
    )
    expect(screen.getByRole('button', { name: 'Add closure' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add a closure' })).not.toBeInTheDocument()
  })

  it('searches all upcoming closures and returns to the previous page after deletion', async () => {
    const user = userEvent.setup()
    for (let day = 1; day <= 26; day++) {
      const date = '2026-07-' + String(day).padStart(2, '0')
      await requireCreated(
        useStore.getState().addClosure({
          name: day === 26 ? 'Summer break' : 'Studio day ' + day,
          startDate: date,
          endDate: date,
        })
      )
    }
    render(<CompanyClosureSection />)
    const rows = () => screen.getAllByTestId('company-closure-row')
    const search = screen.getByRole('searchbox', { name: 'Search Company closures' })
    expect(rows()).toHaveLength(25)
    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(rows()).toHaveLength(1)
    await user.type(search, 'STUDIO')
    expect(rows()).toHaveLength(25)
    await user.clear(search)
    expect(rows()[0]).toHaveTextContent('Studio day 1')
    await user.click(screen.getByRole('button', { name: 'Next' }))
    await user.click(screen.getByRole('button', { name: /Delete Summer break closure/ }))
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' })
    )
    expect(rows()).toHaveLength(25)
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
  })

  it('shows the required name and complete inclusive date span', async () => {
    await useStore.getState().addClosure({
      name: 'Summer shutdown',
      startDate: '2026-08-01',
      endDate: '2026-08-05',
    })

    render(<CompanyClosureSection />)

    const row = screen.getByTestId('company-closure-row')
    expect(row).toHaveTextContent('Summer shutdown')
    expect(row).toHaveTextContent('Sat 1st – Wed 5th Aug')

    expect(
      screen.getByRole('button', { name: 'Edit Summer shutdown closure, Sat 1st – Wed 5th Aug' })
    ).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Delete Summer shutdown closure, Sat 1st – Wed 5th Aug' })
    ).toBeVisible()
  })

  it("uses the active company's timezone and week-start setting for the visible boundary", async () => {
    vi.setSystemTime(new Date('2026-06-08T00:30:00.000Z'))
    await useStore.getState().addClosure({
      name: 'Wayne Enterprises shutdown',
      startDate: '2026-06-06',
      endDate: '2026-06-07',
    })

    await useStore
      .getState()
      .updateCompany(DEFAULT_COMPANY_ID, { timezone: 'Etc/GMT', weekStartsOn: 1 })
    const { rerender } = render(<CompanyClosureSection />)
    expect(screen.queryByTestId('company-closure-row')).not.toBeInTheDocument()

    await useStore
      .getState()
      .updateCompany(DEFAULT_COMPANY_ID, { timezone: 'Pacific/Honolulu', weekStartsOn: 1 })
    rerender(<CompanyClosureSection />)
    expect(screen.getByTestId('company-closure-row')).toBeInTheDocument()

    await useStore
      .getState()
      .updateCompany(DEFAULT_COMPANY_ID, { timezone: 'Etc/GMT', weekStartsOn: 0 })
    rerender(<CompanyClosureSection />)
    expect(screen.getByTestId('company-closure-row')).toBeInTheDocument()
  })

  it('removes an expired closure when a read brings the next company week while mounted', async () => {
    await useStore
      .getState()
      .updateCompany(DEFAULT_COMPANY_ID, { timezone: 'Etc/GMT', weekStartsOn: 1 })
    getStubPlanningTransport().setToday('2026-06-07')
    await useStore.getState().refreshPlanning({ fresh: true })
    await useStore.getState().addClosure({
      name: 'Wayne Enterprises shutdown',
      startDate: '2026-06-07',
      endDate: '2026-06-07',
    })

    render(<CompanyClosureSection />)
    expect(screen.getByTestId('company-closure-row')).toBeInTheDocument()

    getStubPlanningTransport().setToday('2026-06-08')
    await act(() => useStore.getState().refreshPlanning({ fresh: true }))

    expect(screen.queryByTestId('company-closure-row')).not.toBeInTheDocument()
  })

  it('confirms deletion and keeps the store mutation undoable', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const closure = await requireCreated(
      useStore.getState().addClosure({
        name: 'Summer shutdown',
        startDate: '2026-08-01',
        endDate: '2026-08-05',
      })
    )
    render(<CompanyClosureSection />)

    await user.click(screen.getByRole('button', { name: /Delete Summer shutdown closure/ }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete closure?' })
    queuePlanningPatch(() => ({ upserts: [], removed: [{ entity: 'closures', id: closure.id }] }), {
      replacementGroupId: 'closure-restore-group',
    })
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(useStore.getState().data.closures).toHaveLength(0)

    await expect(useStore.getState().undoPlanning()).resolves.toBe(true)
    expect(useStore.getState().data.closures).toHaveLength(1)
  })

  it('keeps closure mutation controls hidden for viewers', async () => {
    await useStore.getState().addClosure({
      name: 'Summer shutdown',
      startDate: '2026-08-01',
      endDate: '2026-08-05',
    })
    render(
      <PermissionContext.Provider value={permissionValue('viewer')}>
        <CompanyClosureSection />
      </PermissionContext.Provider>
    )

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByTestId('company-closure-row')).toBeInTheDocument()
  })
})
