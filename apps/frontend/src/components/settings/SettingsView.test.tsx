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

// Compiling the whole message catalogue can outlast the default 5s timeout.
vi.setConfig({ testTimeout: 30_000 })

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

async function chooseOption(trigger: HTMLElement, value: string) {
  const user = userEvent.setup({ delay: null })
  trigger.focus()
  await user.keyboard('{ArrowDown}')
  const option = await waitFor(() => {
    const match = document.querySelector<HTMLElement>(`[role="option"][data-value="${value}"]`)
    if (!match) throw new Error(`Option with data-value="${value}" not found`)
    return match
  })
  await user.click(option)
}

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

  it('keeps company language read-only for admins and editors', () => {
    window.history.replaceState(null, '', '/settings#data-and-support')
    for (const role of ['admin', 'editor'] as const) {
      const { unmount } = render(
        <PermissionContext.Provider value={permissionValue(role, 'resolved')}>
          <SettingsView />
        </PermissionContext.Provider>
      )
      expect(screen.queryByRole('combobox', { name: 'Language' }), role).not.toBeInTheDocument()
      expect(screen.getByRole('cell', { name: 'English' }), role).toBeInTheDocument()
      unmount()
    }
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

  it('re-renders a routed SettingsView immediately on a password-confirmed second-locale language update and surfaces refused writes', async () => {
    vi.resetModules()
    const { compilePseudoLocaleI18n } = await import('@/test/pseudoLocaleI18n')
    const compiled = await compilePseudoLocaleI18n()
    let serverLanguage: 'en' | 'fr' = 'en'
    let rejectNextLanguageUpdate = false
    const updateCompanyLanguage = vi.fn(async (_companyId: string, next: 'en' | 'fr') => {
      if (rejectNextLanguageUpdate) {
        rejectNextLanguageUpdate = false
        return {
          ok: false as const,
          failure: { status: 403, message: 'Language update refused.' },
        }
      }
      serverLanguage = next
      return { ok: true as const, data: undefined, headers: new Headers() }
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
        if (url.includes('/api/v1/auth/password-confirmation')) {
          return Response.json({ data: { confirmationId: 'confirm-lang-route-1' } })
        }
        return Response.json({
          server: {
            connectivity: 'ok',
            database: { status: 'ok', schemaVersion: 38 },
            persistence: 'unknown',
            backup: { status: 'unavailable', lastSuccessAt: null },
          },
        })
      })
    )
    vi.doMock('@/i18n', () => compiled.i18n)
    vi.doMock('@/data/companyDataRequests', () => ({
      companyDataRequests: { updateCompanyLanguage },
    }))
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
        planning: {
          ...localizedStore.getState().planning,
          phase: { kind: 'ready', lastWrite: null },
          revision: 1,
          context: { identity: 'test', companyId },
        },
        planningReadyForReplacement: () => true,
        suspendPlanningIntents: () => () => {},
        notice: null,
        refreshPlanning: async () => {
          localizedStore.setState((state) => ({
            data: {
              ...state.data,
              companies: state.data.companies.map((company) =>
                company.id === companyId
                  ? { ...company, language: serverLanguage as 'en' }
                  : company
              ),
            },
          }))
          return true
        },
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

      rtlRender(
        <QueryClientProvider client={new QueryClient()}>
          <LocalizedOwner>
            <RouterProvider router={memoryRouter} />
          </LocalizedOwner>
        </QueryClientProvider>
      )

      expect(screen.getByRole('heading', { name: 'Settings', level: 1 })).toBeInTheDocument()
      const trigger = screen.getByRole('combobox', { name: 'Language' })
      expect(trigger).toHaveTextContent('English')

      // Switch to French through the password confirmation dialog.
      await chooseOption(trigger, 'fr')
      await screen.findByRole('dialog', { name: 'Confirm language change' })
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'fixture-password-2026' },
      })
      fireEvent.click(screen.getByTestId('password-confirmation-submit'))

      await waitFor(() =>
        expect(screen.getByRole('heading', { name: '[fr] Settings', level: 1 })).toBeInTheDocument()
      )
      expect(document.documentElement.lang).toBe('fr')
      expect(screen.getByRole('combobox', { name: '[fr] Language' })).toHaveTextContent(
        /français|fr/i
      )
      expect(screen.getByRole('combobox', { name: '[fr] Language' })).toHaveFocus()

      // A refused update keeps the stored language, re-enables the control, and records an error notice.
      rejectNextLanguageUpdate = true
      await chooseOption(screen.getByRole('combobox', { name: '[fr] Language' }), 'en')
      await screen.findByRole('dialog', { name: '[fr] Confirm language change' })
      fireEvent.change(screen.getByLabelText('[fr] Password'), {
        target: { value: 'fixture-password-2026' },
      })
      fireEvent.click(screen.getByTestId('password-confirmation-submit'))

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
      expect(screen.getByRole('combobox', { name: '[fr] Language' })).toHaveTextContent(
        /français|fr/i
      )
    } finally {
      vi.doUnmock('@/i18n')
      vi.doUnmock('@/data/companyDataRequests')
      vi.doUnmock('@capacitylens/shared/types/entities')
      vi.resetModules()
      document.documentElement.lang = 'en'
      await compiled.cleanup()
    }
  })
})
