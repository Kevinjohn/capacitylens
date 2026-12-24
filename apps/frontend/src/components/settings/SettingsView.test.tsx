import { describe, it, expect, beforeEach, vi } from 'vitest'
import { fireEvent, render as rtlRender, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { SettingsView } from './SettingsView'
import { useStore } from '@/store/useStore'
import { resetStoreWithCompany, DEFAULT_COMPANY_ID } from '@/test/fixtures'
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

  it('keeps every working day changed by quick clicks', async () => {
    render(<SettingsView />)

    for (const name of ['Monday', 'Friday', 'Saturday']) {
      fireEvent.click(screen.getByRole('checkbox', { name }))
    }

    await waitFor(() =>
      expect(useStore.getState().data.companies[0]?.workingDays).toEqual([2, 3, 4, 6])
    )
  })
})
