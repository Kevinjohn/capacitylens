import { it, expect, vi } from 'vitest'
import { screen, act, fireEvent, waitFor } from '@testing-library/react'
import { useStore } from '@/store/useStore'
import { loadPlanningData, makeAppData, makeCompany, DEFAULT_COMPANY_ID } from '@/test/fixtures'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import { setUpAppShellTests, companyDirectory, renderAppShell } from '@/test/AppShellTestKit'

const i18nMocks = vi.hoisted(() => ({ syncLocaleFromCompany: vi.fn() }))
vi.mock('@/i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/i18n')>()),
  syncLocaleFromCompany: i18nMocks.syncLocaleFromCompany,
}))

setUpAppShellTests(i18nMocks.syncLocaleFromCompany)

it('consumes a joined-company query only once and preserves later route queries', async () => {
  renderAppShell({
    initialEntries: [`/?joinedCompany=${DEFAULT_COMPANY_ID}`],
    includeLocationProbe: true,
  })

  await waitFor(() => expect(screen.getByTestId('location-probe')).toHaveTextContent(/^\/$/))
  fireEvent.click(screen.getByTestId('location-probe'))
  await waitFor(() =>
    expect(screen.getByTestId('location-probe')).toHaveTextContent('/settings?tab=security')
  )
})

it('removes only the joined-company handoff from the entry query', async () => {
  renderAppShell({
    initialEntries: [`/?tab=security&joinedCompany=${DEFAULT_COMPANY_ID}&view=archived#members`],
    includeLocationProbe: true,
  })

  await waitFor(() =>
    expect(screen.getByTestId('location-probe')).toHaveTextContent(
      '/?tab=security&view=archived#members'
    )
  )
})

it('waits for initial hydration before consuming a joined-company handoff', async () => {
  useStore.getState().setActiveCompany(null)
  useStore.getState().setHydrated(false)

  renderAppShell({ initialEntries: [`/?joinedCompany=${DEFAULT_COMPANY_ID}`] })

  await waitFor(() =>
    expect(
      useStore.getState().companySummaries.some((company) => company.id === DEFAULT_COMPANY_ID)
    ).toBe(true)
  )
  expect(useStore.getState().activeCompanyId).toBeNull()
  expect(screen.getByRole('status')).toHaveTextContent('Loading')

  act(() => useStore.getState().setHydrated(true))
  await waitFor(() => expect(useStore.getState().activeCompanyId).toBe(DEFAULT_COMPANY_ID))
})

it('does not reuse a consumed joined-company handoff after a later company-list refresh', async () => {
  const otherCompanyId = 'acct-other'
  const companies = [makeCompany(), makeCompany({ id: otherCompanyId, name: 'Other Co' })]
  companyDirectory.response = companies.map(({ id, name }) => ({ id, name, role: 'owner' }))
  loadPlanningData(makeAppData({ companies }))
  useStore
    .getState()
    .setCompanySummaries({ list: companies.map(({ id, name }) => ({ id, name, role: 'owner' })) })
  useStore.getState().setActiveCompany(otherCompanyId)

  renderAppShell({ initialEntries: [`/?joinedCompany=${DEFAULT_COMPANY_ID}`] })
  act(() => useStore.getState().setHydrated(true))
  await waitFor(() => expect(useStore.getState().activeCompanyId).toBe(DEFAULT_COMPANY_ID))

  act(() => {
    useStore.getState().setActiveCompany(otherCompanyId)
    useStore.getState().setCompanySummaries({
      list: companies.map(({ id, name }) => ({ id, name, role: 'owner' })),
    })
  })

  expect(useStore.getState().activeCompanyId).toBe(otherCompanyId)
})

it('does not apply a late joined-company handoff after an explicit company choice', async () => {
  const lateCompanyId = 'acct-late'
  useStore.getState().setActiveCompany(null)

  renderAppShell({ initialEntries: [`/?joinedCompany=${lateCompanyId}`] })
  await waitFor(() =>
    expect(
      useStore.getState().companySummaries.some((company) => company.id === DEFAULT_COMPANY_ID)
    ).toBe(true)
  )

  act(() => useStore.getState().setActiveCompany(DEFAULT_COMPANY_ID))
  act(() => {
    useStore.getState().setCompanySummaries({
      list: [
        ...useStore.getState().companySummaries,
        { id: lateCompanyId, name: 'Late Co', role: 'owner' },
      ],
    })
  })

  expect(useStore.getState().activeCompanyId).toBe(DEFAULT_COMPANY_ID)
})

it('enters the last-selected company from device storage when multiple memberships exist', async () => {
  const otherCompanyId = 'acct-other'
  const companies = [makeCompany(), makeCompany({ id: otherCompanyId, name: 'Other Co' })]
  companyDirectory.response = companies.map(({ id, name }) => ({ id, name, role: 'owner' }))
  localStorage.setItem('capacitylens/lastCompanyId', otherCompanyId)
  loadPlanningData(makeAppData({ companies }))
  useStore.setState({
    activeCompanyId: null,
    companySummaries: companies.map(({ id, name }) => ({ id, name, role: 'owner' as const })),
    companySummariesComplete: true,
  })

  renderAppShell({})

  await waitFor(() => expect(useStore.getState().activeCompanyId).toBe(otherCompanyId))
  expect(screen.getByTestId('company-switcher')).toHaveTextContent('Other Co')
  localStorage.removeItem('capacitylens/lastCompanyId')
})

it('falls back to the first available company when multiple memberships exist and no preference is stored', async () => {
  localStorage.removeItem('capacitylens/lastCompanyId')
  const otherCompanyId = 'acct-other'
  const companies = [makeCompany(), makeCompany({ id: otherCompanyId, name: 'Other Co' })]
  companyDirectory.response = companies.map(({ id, name }) => ({ id, name, role: 'owner' }))
  loadPlanningData(makeAppData({ companies }))
  useStore.setState({
    activeCompanyId: null,
    companySummaries: companies.map(({ id, name }) => ({ id, name, role: 'owner' as const })),
    companySummariesComplete: true,
  })

  renderAppShell({})

  await waitFor(() => expect(useStore.getState().activeCompanyId).toBe(DEFAULT_COMPANY_ID))
  expect(localStorage.getItem('capacitylens/lastCompanyId')).toBe(DEFAULT_COMPANY_ID)
  localStorage.removeItem('capacitylens/lastCompanyId')
})

it('loads until the directory is complete, then opens its sole company', async () => {
  companyDirectory.pending = true
  loadPlanningData(createEmptyAppData())
  useStore.setState({
    activeCompanyId: null,
    companySummaries: [{ id: 'only-valid-row', name: 'Only Visible Co', role: 'owner' }],
    companySummariesComplete: false,
  })

  renderAppShell({})

  await waitFor(() => expect(useStore.getState().activeCompanyId).toBeNull())
  expect(screen.getByRole('status')).toHaveTextContent('Loading')

  act(() => {
    void useStore.getState().setCompanySummaries({
      list: [{ id: 'only-valid-row', name: 'Only Visible Co', role: 'owner' }],
      complete: true,
    })
  })
  await waitFor(() => expect(useStore.getState().activeCompanyId).toBe('only-valid-row'))
})

it('offers recovery when the sole membership role is unavailable', async () => {
  companyDirectory.response = [
    {
      id: 'unavailable-company',
      name: 'Unavailable Co',
      role: 'viewer',
      roleStatus: 'unavailable',
    },
  ]
  loadPlanningData(createEmptyAppData())
  useStore.setState({
    activeCompanyId: null,
    companySummaries: [
      {
        id: 'unavailable-company',
        name: 'Unavailable Co',
        role: 'viewer',
        roleStatus: 'unavailable',
      },
    ],
  })

  renderAppShell({})

  expect(await screen.findByRole('alert')).toHaveTextContent('Could not verify company access.')
  expect(screen.getByRole('button', { name: 'Check again' })).toBeEnabled()
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeEnabled()
  expect(useStore.getState().activeCompanyId).toBeNull()
})

it('opens the sole server-selected company after a reload even when an invite handoff is present', async () => {
  useStore.setState({ activeCompanyId: null })

  renderAppShell({ initialEntries: ['/clients?joinedCompany=not-yet-authorized'] })

  await waitFor(() => expect(useStore.getState().activeCompanyId).toBe(DEFAULT_COMPANY_ID))
  expect(screen.getByRole('link', { name: 'Schedule' })).toBeInTheDocument()
})

it('keeps the server-selected company when its active set is empty', async () => {
  const summary = { id: DEFAULT_COMPANY_ID, name: 'Wayne Enterprises', role: 'owner' as const }
  useStore.setState({
    activeCompanyId: null,
    companySummaries: [summary],
  })
  renderAppShell({})
  await waitFor(() => expect(useStore.getState().activeCompanyId).toBe(DEFAULT_COMPANY_ID))

  act(() => {
    loadPlanningData(createEmptyAppData())
    useStore.getState().setCompanySummaries({ list: [summary] })
  })

  await waitFor(() => expect(useStore.getState().activeCompanyId).toBe(DEFAULT_COMPANY_ID))
  expect(screen.getByRole('link', { name: 'Schedule' })).toBeInTheDocument()
  expect(useStore.getState().notice).toBeNull()
})
