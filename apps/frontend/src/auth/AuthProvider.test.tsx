import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import type { MasqueradeBootstrapStatus } from './masqueradeApi'
import { AUTH_INVALIDATION_STORAGE_KEY } from './signOut'
import { renderFreshProvider, makeBootstrapResponse } from '@/test/AuthProviderTestKit'
import { createDeferred } from '@/test/createDeferred'

// Compiling the whole message catalogue can outlast the default 5s timeout.
vi.setConfig({ testTimeout: 30_000 })

const authBootstrapMocks = vi.hoisted(() => ({
  masqueradeStatus: vi.fn<() => Promise<MasqueradeBootstrapStatus>>(async () => ({
    active: false,
    masqueradeToken: 'idle',
  })),
}))
vi.mock('./masqueradeApi', () => ({
  masqueradeApi: { status: authBootstrapMocks.masqueradeStatus },
}))

afterEach(() => {
  authBootstrapMocks.masqueradeStatus
    .mockReset()
    .mockResolvedValue({ active: false, masqueradeToken: 'idle' })
  localStorage.clear()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('AuthProvider — server mode', () => {
  it('signals company-data access only after a successful auth check', async () => {
    const auth = createDeferred<Response>()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => auth.promise)
    )
    const onCompanyAccessReady = vi.fn()
    const { AuthProvider } = await renderFreshProvider()
    render(
      <AuthProvider onCompanyAccessReady={onCompanyAccessReady}>
        <div>app-content</div>
      </AuthProvider>
    )

    expect(onCompanyAccessReady).not.toHaveBeenCalled()
    expect(screen.queryByText('app-content')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session…')

    await act(async () => {
      auth.resolve(
        makeBootstrapResponse(200, {
          user: {
            id: 'authenticated-user',
            name: 'Authenticated user',
            email: 'authenticated@example.test',
          },
        })
      )
    })

    expect(await screen.findByText('app-content')).toBeInTheDocument()
    await waitFor(() => expect(onCompanyAccessReady).toHaveBeenCalledOnce())
  })
  it('hides company data immediately when a sibling tab signs out, then rechecks the session', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(
        makeBootstrapResponse(200, {
          user: { id: 'u1', email: 'a@b.test' },
        })
      )
      .mockResolvedValue(
        makeBootstrapResponse(401, {
          errors: [{ code: 'E_SIGN_IN_REQUIRED', message: 'Sign-in required.' }],
        })
      )
    vi.stubGlobal('fetch', fetchSpy)
    const { AuthProvider, useStore } = await renderFreshProvider()
    const { queryClient } = await import('@/api/queryClient')
    render(
      <AuthProvider>
        <div>company-content</div>
      </AuthProvider>
    )
    expect(await screen.findByText('company-content')).toBeInTheDocument()
    queryClient.setQueryData(['private-account'], 'sensitive data')
    useStore.setState({ activeCompanyId: 'a-studio' })

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: AUTH_INVALIDATION_STORAGE_KEY,
          newValue: crypto.randomUUID(),
        })
      )
    })

    expect(useStore.getState().activeCompanyId).toBeNull()
    expect(queryClient.getQueryData(['private-account'])).toBeUndefined()
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session…')
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalledTimes(2)
  })
  it('does not signal company-data access for a signed-out boot', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        makeBootstrapResponse(401, {
          errors: [{ code: 'E_SIGN_IN_REQUIRED', message: 'Sign-in required.' }],
        })
      )
    )
    const onCompanyAccessReady = vi.fn()
    const { AuthProvider } = await renderFreshProvider()
    render(
      <AuthProvider onCompanyAccessReady={onCompanyAccessReady}>
        <div>app-content</div>
      </AuthProvider>
    )

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(onCompanyAccessReady).not.toHaveBeenCalled()
    expect(screen.queryByText('app-content')).not.toBeInTheDocument()
  })
  it.each([
    [
      { emailVerified: false, admission: { admitted: false, requirements: {} } },
      'access-verify-email',
    ],
    [{ emailVerified: true, admission: { admitted: false, requirements: {} } }, 'access-admission'],
    [
      {
        emailVerified: true,
        admission: { admitted: true, requirements: {} },
        membershipRequired: true,
      },
      'access-membership',
    ],
  ])(
    'holds a signed-in identity on its limited screen until every gate passes (%o)',
    async (gates, screenId) => {
      const onCompanyAccessReady = vi.fn()
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValue(
            makeBootstrapResponse(200, { user: { id: 'u1', email: 'a@b.test' }, ...gates })
          )
      )
      const { AuthProvider } = await renderFreshProvider()
      render(
        <AuthProvider onCompanyAccessReady={onCompanyAccessReady}>
          <div>app-content</div>
        </AuthProvider>
      )
      expect(await screen.findByTestId(screenId)).toBeInTheDocument()
      expect(screen.queryByText('app-content')).not.toBeInTheDocument()
      expect(onCompanyAccessReady).not.toHaveBeenCalled()
    }
  )
  it.each([
    [{ emailVerified: false, admission: { admitted: false, requirements: {} } }],
    [{ emailVerified: true, admission: { admitted: false, requirements: {} } }],
    [
      {
        emailVerified: true,
        admission: { admitted: true, requirements: {} },
        companySetupRequired: true,
      },
    ],
  ])('opens an emailed password-reset link past every limited screen (%o)', async (gates) => {
    window.history.replaceState(null, '', '/reset-password#token=single-use-token')
    try {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValue(
            makeBootstrapResponse(200, { user: { id: 'u1', email: 'a@b.test' }, ...gates })
          )
      )
      const onCompanyAccessReady = vi.fn()
      const { AuthProvider } = await renderFreshProvider()
      render(
        <AuthProvider onCompanyAccessReady={onCompanyAccessReady}>
          <div>reset-page</div>
        </AuthProvider>
      )
      expect(await screen.findByText('reset-page')).toBeInTheDocument()
      expect(onCompanyAccessReady).not.toHaveBeenCalled()
    } finally {
      window.history.replaceState(null, '', '/')
    }
  })

  it('applies defaultLanguage before sign-in and on company setup, preserves an explicit setup choice across a completed focus recheck, preserves stamped locale on degraded 401, and keeps non-English default when a mounted company signs out', async () => {
    vi.resetModules()
    const { compilePseudoLocaleI18n } = await import('@/test/pseudoLocaleI18n')
    const compiled = await compilePseudoLocaleI18n()
    const syncLocaleSpy = vi.spyOn(compiled.i18n, 'syncLocale')
    vi.doMock('@/i18n', () => compiled.i18n)
    try {
      // Degraded 401 without defaultLanguage retains the server-stamped <html data-default-language>.
      document.documentElement.dataset.defaultLanguage = 'fr'
      compiled.i18n.initializeLocaleFromDocument()
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => new Response('upstream unavailable', { status: 401 }))
      )
      const { AuthProvider } = await import('@/auth/AuthProvider')
      const degradedRender = render(
        <AuthProvider>
          <div>app-content</div>
        </AuthProvider>
      )
      expect(await screen.findByRole('heading', { name: '[fr] Sign in' })).toBeInTheDocument()
      expect(document.documentElement.lang).toBe('fr')
      degradedRender.unmount()
      delete document.documentElement.dataset.defaultLanguage
      compiled.i18n.syncLocale('en')

      // Standard signed-out 401 applies defaultLanguage from the server payload.
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          makeBootstrapResponse(401, {
            errors: [
              {
                code: 'E_SIGN_IN_REQUIRED',
                message: 'Sign-in required.',
                defaultLanguage: 'fr',
              },
            ],
          })
        )
      )
      const { queryClient } = await import('@/api/queryClient')
      queryClient.clear()
      const { unmount } = render(
        <AuthProvider>
          <div>app-content</div>
        </AuthProvider>
      )
      expect(await screen.findByRole('heading', { name: '[fr] Sign in' })).toBeInTheDocument()
      expect(document.documentElement.lang).toBe('fr')
      expect(syncLocaleSpy).toHaveBeenCalledWith('fr')
      unmount()

      // Company Setup preserves an explicit user selection across a fully completed focus recheck.
      syncLocaleSpy.mockClear()
      const focusReply = createDeferred<Response>()
      const setupFetch = vi
        .fn<() => Promise<Response>>()
        .mockResolvedValueOnce(
          makeBootstrapResponse(200, {
            user: { id: 'u-owner', email: 'owner@example.test' },
            companySetupRequired: true,
            defaultLanguage: 'fr',
          })
        )
        .mockImplementationOnce(() => focusReply.promise)
      vi.stubGlobal('fetch', setupFetch)
      queryClient.clear()
      const setupRender = render(
        <AuthProvider>
          <div>app-content</div>
        </AuthProvider>
      )
      expect(await screen.findByTestId('company-setup')).toBeInTheDocument()
      const languageTrigger = screen.getByLabelText('[fr] Language')
      expect(languageTrigger).toHaveTextContent(/français|fr/i)
      expect(document.documentElement.lang).toBe('fr')

      const { default: userEvent } = await import('@testing-library/user-event')
      const user = userEvent.setup({ delay: null })
      languageTrigger.focus()
      await user.keyboard('{ArrowDown}')
      const englishOption = await waitFor(() => {
        const match = document.querySelector<HTMLElement>('[role="option"][data-value="en"]')
        if (!match) throw new Error('Expected English option')
        return match
      })
      await user.click(englishOption)
      expect(screen.getByRole('heading')).toHaveTextContent('Set up your company')
      expect(document.documentElement.lang).toBe('en')

      act(() => {
        window.dispatchEvent(new Event('focus'))
      })
      await waitFor(() => expect(setupFetch).toHaveBeenCalledTimes(2))
      await act(async () => {
        focusReply.resolve(
          makeBootstrapResponse(200, {
            user: { id: 'u-owner', email: 'owner@example.test' },
            companySetupRequired: true,
            defaultLanguage: 'fr',
          })
        )
        await focusReply.promise
      })
      await waitFor(() => expect(queryClient.isFetching()).toBe(0))
      expect(screen.getByRole('heading')).toHaveTextContent('Set up your company')
      expect(screen.getByLabelText('Language')).toHaveTextContent('English')
      expect(document.documentElement.lang).toBe('en')
      setupRender.unmount()

      // When a mounted company shell loses its session, clearing activeCompanyId must not let
      // useCompanyLocale clobber the French installation default back to English.
      syncLocaleSpy.mockClear()
      const { useStore } = await import('@/store/useStore')
      const { useCompanyLocale } = await import('@/components/app-shell/pageEffects')
      const { makeCompany } = await import('@/test/fixtures')
      const englishCompany = makeCompany({ id: 'company-1', language: 'en' })
      useStore.setState((state) => ({
        activeCompanyId: 'company-1',
        data: { ...state.data, companies: [englishCompany] },
      }))

      const signOutReply = createDeferred<Response>()
      vi.stubGlobal(
        'fetch',
        vi
          .fn<() => Promise<Response>>()
          .mockResolvedValueOnce(
            makeBootstrapResponse(200, {
              user: { id: 'u-owner', email: 'owner@example.test' },
              companySetupRequired: false,
              defaultLanguage: 'fr',
            })
          )
          .mockImplementationOnce(() => signOutReply.promise)
      )

      function MountedCompanyShell() {
        const companies = useStore((state) => state.data.companies)
        const activeCompanyId = useStore((state) => state.activeCompanyId)
        useCompanyLocale(companies, activeCompanyId)
        return <div>mounted-company</div>
      }

      queryClient.clear()
      const shellRender = render(
        <AuthProvider>
          <MountedCompanyShell />
        </AuthProvider>
      )
      expect(await screen.findByText('mounted-company')).toBeInTheDocument()
      expect(document.documentElement.lang).toBe('en')

      act(() => {
        window.dispatchEvent(new Event('focus'))
      })
      await act(async () => {
        signOutReply.resolve(
          makeBootstrapResponse(401, {
            errors: [
              {
                code: 'E_SIGN_IN_REQUIRED',
                message: 'Sign-in required.',
                defaultLanguage: 'fr',
              },
            ],
          })
        )
        await signOutReply.promise
      })
      expect(await screen.findByRole('heading', { name: '[fr] Sign in' })).toBeInTheDocument()
      expect(document.documentElement.lang).toBe('fr')
      shellRender.unmount()
      useStore.setState({ activeCompanyId: null })
    } finally {
      vi.doUnmock('@/i18n')
      vi.resetModules()
      delete document.documentElement.dataset.defaultLanguage
      document.documentElement.lang = 'en'
      await compiled.cleanup()
    }
  })
})
