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

  it('re-renders a routed SettingsView immediately on a real second-locale company language update and surfaces rejected writes', async () => {
    vi.resetModules()
    const { compilePseudoLocaleI18n } = await import('@/test/pseudoLocaleI18n')
    const compiled = await compilePseudoLocaleI18n()
    vi.doMock('@/i18n', () => compiled.i18n)
    vi.doMock('@capacitylens/shared/types/entities', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@capacitylens/shared/types/entities')>()
      return {
        ...actual,
        SUPPORTED_LANGUAGES: ['en', 'fr'],
        isSupportedLanguage: (value: unknown) => value === 'en' || value === 'fr',
      }
    })
    try {
      const { createMemoryRouter, Outlet, RouterProvider } = await import('react-router')
      const { SettingsView: LocalizedSettingsView } = await import('./SettingsView')
      const { useCompanyLocale } = await import('@/components/app-shell/pageEffects')
      const { useStore: localizedStore } = await import('@/store/useStore')
      const {
        makeAppData,
        makeCompany,
        DEFAULT_COMPANY_ID: companyId,
      } = await import('@/test/fixtures')
      const { OwnerPermissions: LocalizedOwner } = await import('@/test/ownerPermissions')
      const { useLocale } = compiled.i18n

      localizedStore.setState({
        activeCompanyId: companyId,
        data: makeAppData({ companies: [makeCompany({ id: companyId, language: 'en' })] }),
        notice: null,
      })

      // Mirror AppShell + router.tsx's LocalizedRoute: the route element is created once at router
      // construction and rendered through <Outlet />.
      function ShellLayout() {
        useLocale()
        const companies = localizedStore((state) => state.data.companies)
        const activeCompanyId = localizedStore((state) => state.activeCompanyId)
        useCompanyLocale(companies, activeCompanyId)
        return <Outlet />
      }
      function LocalizedOutlet({ render: renderRoute }: { render: () => ReactNode }) {
        useLocale()
        return <>{renderRoute()}</>
      }

      const memoryRouter = createMemoryRouter(
        [
          {
            path: '/',
            element: <ShellLayout />,
            children: [
              {
                path: 'settings',
                element: <LocalizedOutlet render={() => <LocalizedSettingsView />} />,
              },
            ],
          },
        ],
        { initialEntries: ['/settings#data-and-support'] }
      )

      const originalUpdate = localizedStore.getState().updateCompany
      let rejectNext = false
      localizedStore.setState({
        updateCompany: async (id, patch) => {
          if (rejectNext) {
            rejectNext = false
            throw new Error('Language update refused.')
          }
          localizedStore.setState((state) => ({
            data: {
              ...state.data,
              companies: state.data.companies.map((company) =>
                company.id === id
                  ? {
                      ...company,
                      ...(patch.language !== undefined ? { language: patch.language } : {}),
                    }
                  : company
              ),
            },
          }))
        },
      })

      rtlRender(
        <QueryClientProvider client={new QueryClient()}>
          <LocalizedOwner>
            <RouterProvider router={memoryRouter} />
          </LocalizedOwner>
        </QueryClientProvider>
      )

      expect(screen.getByRole('heading', { name: 'Settings', level: 1 })).toBeInTheDocument()
      const select = screen.getByRole('combobox', { name: 'Language' })
      expect(select).toHaveValue('en')
      select.focus()

      // Switch to French: the routed Settings heading and labels re-render in place.
      fireEvent.change(select, { target: { value: 'fr' } })
      await waitFor(() =>
        expect(screen.getByRole('heading', { name: '[fr] Settings', level: 1 })).toBeInTheDocument()
      )
      expect(document.documentElement.lang).toBe('fr')
      expect(screen.getByRole('combobox', { name: '[fr] Language' })).toHaveValue('fr')
      expect(screen.getByRole('combobox', { name: '[fr] Language' })).toHaveFocus()

      // A rejected write keeps the stored language, re-enables the control, and records an error notice.
      rejectNext = true
      fireEvent.change(screen.getByRole('combobox', { name: '[fr] Language' }), {
        target: { value: 'en' },
      })
      await waitFor(() =>
        expect(localizedStore.getState().notice).toMatchObject({
          tone: 'error',
          message: 'Language update refused.',
        })
      )
      expect(
        localizedStore.getState().data.companies.find((company) => company.id === companyId)
          ?.language
      ).toBe('fr')
      expect(screen.getByRole('combobox', { name: '[fr] Language' })).toBeEnabled()
      expect(screen.getByRole('combobox', { name: '[fr] Language' })).toHaveValue('fr')

      localizedStore.setState({ updateCompany: originalUpdate })
    } finally {
      vi.doUnmock('@/i18n')
      vi.doUnmock('@capacitylens/shared/types/entities')
      vi.resetModules()
      document.documentElement.lang = 'en'
      await compiled.cleanup()
    }
  })
})
