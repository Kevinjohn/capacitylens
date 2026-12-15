import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, render as rtlRender, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import userEvent from '@testing-library/user-event'
import { SettingsView } from './SettingsView'
import { useStore } from '@/store/useStore'
import { resetStoreWithCompany, DEFAULT_COMPANY_ID } from '@/test/fixtures'
import { PermissionContext } from '@/auth/permissionContext'
import { permissionValue, masqueradeGrantFor } from '@/test/permissionGrants'

const render = (ui: ReactNode) =>
  rtlRender(ui, {
    wrapper: ({ children }) => (
      <MemoryRouter
        initialEntries={[
          `${window.location.pathname}${window.location.search}${window.location.hash}`,
        ]}
      >
        {children}
      </MemoryRouter>
    ),
  })

beforeEach(async () => {
  window.history.replaceState(null, '', '/settings')
  await resetStoreWithCompany()
  useStore.getState().setTheme('light')
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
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
  )
})

afterEach(() => vi.unstubAllEnvs())

describe('SettingsView — grouped information architecture', () => {
  it('selects one visible panel and exposes its selected tab', () => {
    render(<SettingsView />)

    const tabs = screen.getByRole('tablist', { name: 'Settings sections' })
    const items = within(tabs).getAllByRole('tab')
    expect(items.map((item) => item.textContent)).toEqual([
      'Company setup',
      'Scheduling features',
      'My display',
      'Data and support',
    ])
    expect(items[0]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('region', { name: 'Company setup' })).not.toHaveFocus()
    expect(screen.getByRole('heading', { name: 'Company setup' })).not.toHaveFocus()
    expect(screen.queryByRole('region', { name: 'My display' })).not.toBeInTheDocument()
  })

  it('opens a linked panel directly and selects its tab without moving focus to content', () => {
    window.history.replaceState(null, '', '/settings#my-display')
    const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
    render(<SettingsView />)

    const panel = screen.getByRole('region', { name: 'My display' })
    expect(screen.getByRole('tab', { name: 'My display' })).toHaveAttribute('aria-selected', 'true')
    expect(panel).not.toHaveFocus()
    expect(screen.getByRole('heading', { name: 'My display' })).not.toHaveFocus()
    expect(scroll).not.toHaveBeenCalled()
    scroll.mockRestore()
  })

  it('keeps focus on the selected tab without scrolling it away', async () => {
    const user = userEvent.setup()
    const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
    render(<SettingsView />)

    const tab = screen.getByRole('tab', { name: 'Data and support' })
    await user.click(tab)

    expect(tab).toHaveAttribute('aria-selected', 'true')
    expect(tab).toHaveFocus()
    expect(screen.getByRole('region', { name: 'Data and support' })).not.toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    const previousTab = screen.getByRole('tab', { name: 'My display' })
    await user.keyboard('{Enter}')
    expect(previousTab).toHaveAttribute('aria-selected', 'true')
    expect(previousTab).toHaveFocus()
    expect(screen.getByRole('heading', { name: 'My display' })).not.toHaveFocus()
    expect(scroll).not.toHaveBeenCalled()
    scroll.mockRestore()
  })

  it('shows controls for each selected panel and labels personal versus shared scope', async () => {
    const user = userEvent.setup()
    vi.stubEnv('VITE_CAPACITYLENS_BUILD_SHA', 'a1b2c3d')
    vi.stubEnv('VITE_CAPACITYLENS_FEEDBACK_MAILTO', 'owner@example.com')
    render(<SettingsView />)

    const company = screen.getByRole('region', { name: 'Company setup' })
    expect(
      within(company).getByText('Shared with everyone who has access to this company.')
    ).toBeVisible()
    expect(within(company).queryByText(/Company setting/)).not.toBeInTheDocument()
    expect(within(company).getByRole('radio', { name: 'Days' })).toBeVisible()
    expect(within(company).getByRole('group', { name: 'Company working days' })).toBeVisible()
    expect(within(company).getByRole('heading', { name: 'Date format', level: 3 })).toBeVisible()
    expect(within(company).getByRole('radio', { name: 'Everyone' })).toBeVisible()

    await user.click(screen.getByRole('tab', { name: 'Scheduling features' }))
    const features = screen.getByRole('region', { name: 'Scheduling features' })
    expect(
      within(features).getByRole('heading', { name: 'Company features', level: 3 })
    ).toBeVisible()
    for (const name of [
      'Use disciplines',
      'Show placeholders',
      'Show external resources',
      'Inline activity creation',
      'Show task field in schedule',
    ]) {
      expect(within(features).getByRole('switch', { name })).toBeVisible()
    }

    await user.click(screen.getByRole('tab', { name: 'My display' }))
    const display = screen.getByRole('region', { name: 'My display' })
    expect(within(display).getByText('Applies only to your display on this device.')).toBeVisible()
    expect(within(display).queryByText(/This device/)).not.toBeInTheDocument()
    for (const heading of [
      'Schedule on this device',
      'Allocation labels on this device',
      'Utilisation figures on this device',
      'Appearance on this device',
    ]) {
      expect(within(display).getByRole('heading', { name: heading, level: 3 })).toBeVisible()
    }

    await user.click(screen.getByRole('tab', { name: 'Data and support' }))
    const support = screen.getByRole('region', { name: 'Data and support' })
    for (const heading of ['Import and export', 'Company details']) {
      expect(within(support).getByRole('heading', { name: heading, level: 3 })).toBeVisible()
    }
    expect(within(support).queryByRole('heading', { name: 'Device data' })).not.toBeInTheDocument()
    expect(
      within(support).queryByRole('heading', { name: 'Deleted items' })
    ).not.toBeInTheDocument()
    expect(within(support).queryByTestId('settings-build-details')).not.toBeInTheDocument()
    expect(screen.queryByTestId('build-stamp')).not.toBeInTheDocument()
    expect(screen.queryByTestId('send-feedback')).not.toBeInTheDocument()
    expect(within(support).getByText(/Editors and higher can rename the company/)).toBeVisible()
    expect(
      within(support).getByText('Company data; available actions depend on your role.')
    ).toBeVisible()
    expect(
      within(support).queryByText('Company data — available actions depend on your access.')
    ).not.toBeInTheDocument()
    expect(within(support).queryByRole('heading', { name: 'Diagnostics' })).not.toBeInTheDocument()
  })

  it('keeps device controls usable for viewers within the device group', async () => {
    const user = userEvent.setup()
    render(
      <PermissionContext.Provider value={permissionValue('viewer', 'resolved')}>
        <SettingsView />
      </PermissionContext.Provider>
    )
    const company = screen.getByRole('region', { name: 'Company setup' })
    expect(within(company).getByRole('radio', { name: 'Everyone' })).toBeDisabled()
    const tabs = screen.getByRole('tablist', { name: 'Settings sections' })
    await user.click(within(tabs).getByRole('tab', { name: 'Data and support' }))
    // The Viewer guide sends people here for their company's name, which no menu shows.
    const support = screen.getByRole('region', { name: 'Data and support' })
    expect(within(support).getByRole('row', { name: 'Company name Test Co' })).toBeVisible()
    expect(within(support).queryByRole('textbox', { name: 'Company name' })).not.toBeInTheDocument()
    await user.click(within(tabs).getByRole('tab', { name: 'My display' }))
    const display = screen.getByRole('region', { name: 'My display' })
    const minimise = within(display).getByRole('switch', { name: 'Minimise weekends' })
    const before = useStore.getState().minimiseWeekends
    expect(minimise).toBeEnabled()
    await user.click(minimise)
    expect(useStore.getState().minimiseWeekends).toBe(!before)
    act(() => useStore.getState().setMinimiseWeekends(before))
  })

  it('retains the existing permission exceptions during an active masquerade', async () => {
    const user = userEvent.setup()
    useStore.getState().setMasquerade({
      kind: 'active',
      generation: 1,
      state: {
        companyId: DEFAULT_COMPANY_ID,
        targetUserId: 'u-viewer',
        targetName: 'Selina Kyle',
        effectiveRole: 'owner',
        ...masqueradeGrantFor('owner'),
        startedAt: '2026-09-01T10:00:00.000Z',
        expiresAt: '2999-09-01T10:15:00.000Z',
        token: 'token-1',
      },
    })
    try {
      render(
        <PermissionContext.Provider
          value={{ role: 'owner', status: 'resolved', grant: masqueradeGrantFor('owner') }}
        >
          <SettingsView />
        </PermissionContext.Provider>
      )
      expect(screen.getByRole('radio', { name: 'Days' })).toBeDisabled()
      expect(screen.getByRole('radio', { name: 'Everyone' })).toBeEnabled()
      const tabs = screen.getByRole('tablist', { name: 'Settings sections' })
      await user.click(within(tabs).getByRole('tab', { name: 'Scheduling features' }))
      expect(screen.getByRole('switch', { name: 'Use disciplines' })).toBeDisabled()
      await user.click(within(tabs).getByRole('tab', { name: 'My display' }))
      expect(screen.getByRole('switch', { name: 'Minimise weekends' })).toBeEnabled()
      expect(screen.queryByTestId('archived-section')).not.toBeInTheDocument()
    } finally {
      useStore.getState().setMasquerade({ kind: 'inactive' })
    }
  })

  it('hides Device data and Deleted items in Settings', async () => {
    const user = userEvent.setup()
    render(<SettingsView />)
    await user.click(screen.getByRole('tab', { name: 'Data and support' }))
    const support = screen.getByRole('region', { name: 'Data and support' })
    expect(
      within(support).queryByRole('heading', { name: 'Device data', level: 3 })
    ).not.toBeInTheDocument()
    expect(
      within(support).queryByRole('heading', { name: 'Deleted items', level: 3 })
    ).not.toBeInTheDocument()
  })
})
