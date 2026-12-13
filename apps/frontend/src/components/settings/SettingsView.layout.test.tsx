import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SettingsView } from './SettingsView'
import { useStore } from '@/store/useStore'
import { resetStoreWithCompany, DEFAULT_COMPANY_ID } from '@/test/fixtures'
import { PermissionContext } from '@/auth/permissionContext'
import { permissionValue, masqueradeGrantFor } from '@/test/permissionGrants'

beforeEach(async () => {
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
  it('links each entry in the Settings navigation to its focusable group', () => {
    render(<SettingsView />)

    const navigation = screen.getByRole('navigation', { name: 'Settings sections' })
    const links = within(navigation).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Company setup',
      'Scheduling features',
      'My display',
      'Data and support',
    ])
    for (const link of links) {
      const region = screen.getByRole('region', { name: link.textContent })
      expect(link).toHaveAttribute('href', `#${region.id}`)
      expect(region).toHaveAttribute('tabindex', '-1')
    }
  })

  it('focuses and scrolls to the selected group when opening a Settings section link', () => {
    const previousUrl = window.location.href
    const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
    try {
      window.history.replaceState(null, '', '/settings#my-display')
      render(<SettingsView />)

      expect(screen.getByRole('region', { name: 'My display' })).toHaveFocus()
      expect(scroll).toHaveBeenCalledWith({ block: 'start' })
    } finally {
      window.history.replaceState(null, '', previousUrl)
      scroll.mockRestore()
    }
  })

  it('groups company, feature, device and support controls in the agreed heading order', () => {
    vi.stubEnv('VITE_CAPACITYLENS_BUILD_SHA', 'a1b2c3d')
    vi.stubEnv('VITE_CAPACITYLENS_FEEDBACK_MAILTO', 'owner@example.com')
    render(<SettingsView />)

    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    ).toEqual(['Company setup', 'Scheduling features', 'My display', 'Data and support'])
    const company = screen.getByRole('region', { name: 'Company setup' })
    const features = screen.getByRole('region', { name: 'Scheduling features' })
    const display = screen.getByRole('region', { name: 'My display' })
    const support = screen.getByRole('region', { name: 'Data and support' })
    expect(within(company).queryByText(/Company setting/)).not.toBeInTheDocument()
    expect(within(company).getByRole('radio', { name: 'Days' })).toBeVisible()
    expect(within(company).getByRole('group', { name: 'Company working days' })).toBeVisible()
    expect(within(company).getByRole('heading', { name: 'Date format', level: 3 })).toBeVisible()
    expect(within(company).getByRole('radio', { name: 'Everyone' })).toBeVisible()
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
    expect(within(display).queryByText(/This device/)).not.toBeInTheDocument()
    for (const heading of [
      'Schedule on this device',
      'Allocation labels on this device',
      'Utilisation figures on this device',
      'Appearance on this device',
    ]) {
      expect(within(display).getByRole('heading', { name: heading, level: 3 })).toBeVisible()
    }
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
    // The Viewer guide sends people here for their company's name, which no menu shows.
    const support = screen.getByRole('region', { name: 'Data and support' })
    expect(within(support).getByRole('row', { name: 'Company name Test Co' })).toBeVisible()
    expect(within(support).queryByRole('textbox', { name: 'Company name' })).not.toBeInTheDocument()
    const display = screen.getByRole('region', { name: 'My display' })
    const minimise = within(display).getByRole('switch', { name: 'Minimise weekends' })
    const before = useStore.getState().minimiseWeekends
    expect(minimise).toBeEnabled()
    await user.click(minimise)
    expect(useStore.getState().minimiseWeekends).toBe(!before)
    act(() => useStore.getState().setMinimiseWeekends(before))
  })

  it('retains the existing permission exceptions during a masquerade transition', () => {
    useStore.getState().setMasquerade({
      kind: 'starting',
      pending: { companyId: DEFAULT_COMPANY_ID, targetUserId: 'u-viewer' },
      generation: 1,
      projection: 'warm',
    })
    try {
      render(
        <PermissionContext.Provider
          value={{ role: 'owner', status: 'resolved', grant: masqueradeGrantFor('owner') }}
        >
          <SettingsView />
        </PermissionContext.Provider>
      )
      expect(screen.getByRole('switch', { name: 'Use disciplines' })).toBeDisabled()
      expect(screen.getByRole('radio', { name: 'Days' })).toBeDisabled()
      expect(screen.getByRole('radio', { name: 'Everyone' })).toBeEnabled()
      expect(screen.getByRole('switch', { name: 'Minimise weekends' })).toBeEnabled()
      expect(screen.queryByTestId('archived-section')).not.toBeInTheDocument()
    } finally {
      useStore.getState().setMasquerade({ kind: 'inactive' })
    }
  })

  it('hides Device data and Deleted items in Settings', async () => {
    render(<SettingsView />)
    const support = screen.getByRole('region', { name: 'Data and support' })
    expect(
      within(support).queryByRole('heading', { name: 'Device data', level: 3 })
    ).not.toBeInTheDocument()
    expect(
      within(support).queryByRole('heading', { name: 'Deleted items', level: 3 })
    ).not.toBeInTheDocument()
  })
})
