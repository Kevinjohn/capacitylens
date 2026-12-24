import { describe, it, expect, beforeEach, vi } from 'vitest'
import { fireEvent, render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { SettingsView } from './SettingsView'
import { useStore } from '@/store/useStore'
import {
  DEFAULT_COMPANY_ID,
  makeClient,
  requireValue,
  resetStoreWithCompany,
  updatePlanningFixtureSource,
} from '@/test/fixtures'
import { getStubPlanningTransport } from '@/test/planningTransportHandle'
import type { AppData, Company } from '@capacitylens/shared/types/entities'
import { PermissionContext } from '@/auth/permissionContext'
import { OwnerPermissions } from '@/test/ownerPermissions'
import { permissionValue } from '@/test/permissionGrants'

const render = (ui: ReactNode) =>
  rtlRender(
    <MemoryRouter
      initialEntries={[
        `${window.location.pathname}${window.location.search}${window.location.hash}`,
      ]}
    >
      <QueryClientProvider client={new QueryClient()}>
        <OwnerPermissions>{ui}</OwnerPermissions>
      </QueryClientProvider>
    </MemoryRouter>
  )

const fetchMock = vi.hoisted(() => ({ fetch: vi.fn() }))

beforeEach(async () => {
  window.history.replaceState(null, '', '/settings#getting-started-settings')
  await resetStoreWithCompany()
  useStore.getState().setTheme('light')
  vi.stubGlobal('fetch', fetchMock.fetch)
  fetchMock.fetch.mockReset()
  fetchMock.fetch.mockResolvedValue({
    ok: true,
    json: async () => ({
      server: {
        connectivity: 'ok',
        database: { status: 'ok', schemaVersion: 38 },
        persistence: 'unknown',
        backup: { status: 'unavailable', lastSuccessAt: null },
      },
    }),
  })
})

describe('SettingsView', () => {
  it('switches scheduling mode between Hours, Days and Blocks', async () => {
    const user = userEvent.setup()
    render(<SettingsView />)

    await user.click(screen.getByRole('radio', { name: 'Days' }))
    expect(
      useStore.getState().data.companies.find((a) => a.id === DEFAULT_COMPANY_ID)?.schedulingMode
    ).toBe('days')

    await user.click(screen.getByRole('radio', { name: 'Blocks' }))
    expect(
      useStore.getState().data.companies.find((a) => a.id === DEFAULT_COMPANY_ID)?.schedulingMode
    ).toBe('blocks')
  })

  it('lets admins widen Capacity Overview access while keeping it read-only for editors', async () => {
    const user = userEvent.setup()
    const { unmount } = render(
      <PermissionContext.Provider value={permissionValue('admin', 'resolved')}>
        <SettingsView />
      </PermissionContext.Provider>
    )

    await user.click(screen.getByRole('radio', { name: 'Everyone' }))
    expect(
      useStore.getState().data.companies.find((company) => company.id === DEFAULT_COMPANY_ID)
    ).toHaveProperty('capacityOverviewAccess', 'everyone')
    unmount()

    render(
      <PermissionContext.Provider value={permissionValue('editor', 'resolved')}>
        <SettingsView />
      </PermissionContext.Provider>
    )
    expect(screen.getByRole('radio', { name: 'Admins' })).toBeDisabled()
  })

  it('switches settings section tabs cleanly', async () => {
    const user = userEvent.setup()
    render(<SettingsView />)
    const tabs = screen.getByRole('tablist', { name: 'Settings sections' })
    const schedulingTab = within(tabs).getByRole('tab', { name: 'Scheduling features' })
    await user.click(schedulingTab)
    expect(schedulingTab).toHaveAttribute('aria-selected', 'true')
  })
})

const REFUSED =
  'Someone else changed the company settings, so your change wasn’t saved. Check the current settings, then try again.'

const company = () => requireValue(useStore.getState().data.companies[0])
const saveElsewhere = (changes: Partial<AppData>) =>
  updatePlanningFixtureSource({ ...useStore.getState().data, ...changes })

/** Saves company settings as someone else, without this page learning of it. */
const saveCompanyElsewhere = (changes: Partial<Company>) =>
  saveElsewhere({
    companies: [{ ...company(), updatedAt: new Date().toISOString(), ...changes }],
  })

const settled = () => waitFor(() => expect(useStore.getState().planning.phase.kind).toBe('ready'))

describe('SettingsView with an out-of-date page', () => {
  it.each<{ role: string; name: string; saved: Partial<Company> }>([
    { role: 'radio', name: 'Days', saved: { schedulingMode: 'days' } },
    { role: 'checkbox', name: 'Friday', saved: { workingDays: [1, 2, 3, 4] } },
    { role: 'radio', name: 'Sep 9', saved: { dateStyle: 'month-day' } },
    { role: 'radio', name: 'Everyone', saved: { capacityOverviewAccess: 'everyone' } },
    { role: 'switch', name: 'Use disciplines', saved: { disciplinesEnabled: false } },
    { role: 'switch', name: 'Show placeholders', saved: { placeholdersEnabled: true } },
    { role: 'switch', name: 'Show external resources', saved: { externalEnabled: true } },
    {
      role: 'switch',
      name: 'Inline activity creation',
      saved: { inlineActivityCreateEnabled: true },
    },
    {
      role: 'switch',
      name: 'Show task field in schedule',
      saved: { showTaskFieldInSchedule: true },
    },
  ])('refuses $name, shows the current settings and saves the next try', async (control) => {
    const { role, name, saved } = control
    if (role === 'switch') window.history.replaceState(null, '', '/settings#scheduling-features')
    render(<SettingsView />)
    saveCompanyElsewhere({ name: 'Renamed Elsewhere' })

    await userEvent.click(screen.getByRole(role, { name }))
    await settled()
    expect(useStore.getState().notice).toMatchObject({ message: REFUSED, tone: 'error' })
    expect(company().name).toBe('Renamed Elsewhere')
    expect(company()).not.toMatchObject(saved)

    await userEvent.click(screen.getByRole(role, { name }))
    await settled()
    expect(company()).toMatchObject({ ...saved, name: 'Renamed Elsewhere' })
  })

  it('keeps a typed name when the page catches up mid-edit, and saves the next try', async () => {
    window.history.replaceState(null, '', '/settings#data-and-support')
    const user = userEvent.setup()
    render(<SettingsView />)
    const input = screen.getByRole('textbox', { name: 'Company name' })
    await user.type(input, ' Group')
    saveCompanyElsewhere({ name: 'Renamed Elsewhere' })
    await useStore.getState().refreshPlanning({ fresh: true })
    expect(company().name).toBe('Renamed Elsewhere')

    await user.click(screen.getByRole('button', { name: 'Save name' }))
    await waitFor(() => expect(useStore.getState().notice?.message).toBe(REFUSED))
    expect(company().name).toBe('Renamed Elsewhere')
    expect(input).toHaveValue('Test Co Group')
    expect(screen.getByText('Current name: Renamed Elsewhere')).toBeVisible()

    await user.click(await screen.findByRole('button', { name: 'Save name' }))
    await waitFor(() => expect(company().name).toBe('Test Co Group'))
    expect(screen.queryByText(/^Current name/)).not.toBeInTheDocument()
  })
})

describe('SettingsView with one person changing several settings', () => {
  it('saves three quick clicks', async () => {
    window.history.replaceState(null, '', '/settings#scheduling-features')
    render(<SettingsView />)

    for (const name of ['Use disciplines', 'Show placeholders', 'Show external resources']) {
      fireEvent.click(screen.getByRole('switch', { name }))
    }
    await settled()

    expect(useStore.getState().notice).toBeNull()
    expect(company()).toMatchObject({
      disciplinesEnabled: false,
      placeholdersEnabled: true,
      externalEnabled: true,
    })
  })

  it('keeps every working day changed by quick clicks', async () => {
    render(<SettingsView />)

    for (const name of ['Monday', 'Friday', 'Saturday']) {
      fireEvent.click(screen.getByRole('checkbox', { name }))
    }
    await settled()

    expect(useStore.getState().notice).toBeNull()
    expect(company().workingDays).toEqual([2, 3, 4, 6])
  })

  it('saves a click made while the page is still reading the result of the one before', async () => {
    window.history.replaceState(null, '', '/settings#scheduling-features')
    render(<SettingsView />)
    // Another change in the company leaves the first save's reply waiting for a full read.
    saveElsewhere({ clients: [makeClient({ id: 'c1', companyId: DEFAULT_COMPANY_ID })] })
    const releaseRead = getStubPlanningTransport().holdNextRead()

    fireEvent.click(screen.getByRole('switch', { name: 'Use disciplines' }))
    await waitFor(() =>
      expect(useStore.getState().planning.phase).toHaveProperty('write.commitment')
    )
    fireEvent.click(screen.getByRole('switch', { name: 'Show placeholders' }))
    releaseRead()
    await settled()

    expect(useStore.getState().notice).toBeNull()
    expect(company()).toMatchObject({ disciplinesEnabled: false, placeholdersEnabled: true })
  })

  it('saves a name being typed while the same person changes other settings', async () => {
    window.history.replaceState(null, '', '/settings#data-and-support')
    const user = userEvent.setup()
    render(<SettingsView />)
    await user.type(screen.getByRole('textbox', { name: 'Company name' }), ' Group')

    await user.click(screen.getByRole('tab', { name: 'Scheduling features' }))
    await user.click(screen.getByRole('switch', { name: 'Use disciplines' }))
    await settled()
    await user.click(screen.getByRole('switch', { name: 'Show placeholders' }))
    await settled()
    await user.click(screen.getByRole('tab', { name: 'Data and support' }))
    await user.click(screen.getByRole('button', { name: 'Save name' }))
    await settled()

    expect(useStore.getState().notice).toBeNull()
    expect(company()).toMatchObject({
      name: 'Test Co Group',
      disciplinesEnabled: false,
      placeholdersEnabled: true,
    })
  })
})
