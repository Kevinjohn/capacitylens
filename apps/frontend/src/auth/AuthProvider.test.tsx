import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import type { MasqueradeBootstrapStatus } from './masqueradeApi'
import { AUTH_INVALIDATION_STORAGE_KEY } from './signOut'
import { renderFreshProvider, makeBootstrapResponse } from '@/test/AuthProviderTestKit'
import { createDeferred } from '@/test/createDeferred'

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

  it('applies defaultLanguage before sign-in and on company setup, preserves an explicit setup choice on window focus recheck, and does not override an open company', async () => {
    vi.resetModules()
    const { compilePseudoLocaleI18n } = await import('@/test/pseudoLocaleI18n')
    const compiled = await compilePseudoLocaleI18n()
    const syncLocaleSpy = vi.spyOn(compiled.i18n, 'syncLocale')
    vi.doMock('@/i18n', () => compiled.i18n)
    try {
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
      const { AuthProvider } = await import('@/auth/AuthProvider')
      const { unmount } = render(
        <AuthProvider>
          <div>app-content</div>
        </AuthProvider>
      )
      expect(await screen.findByRole('heading', { name: '[fr] Sign in' })).toBeInTheDocument()
      expect(document.documentElement.lang).toBe('fr')
      expect(syncLocaleSpy).toHaveBeenCalledWith('fr')
      unmount()

      syncLocaleSpy.mockClear()
      const setupFetch = vi.fn(async () =>
        makeBootstrapResponse(200, {
          user: { id: 'u-owner', email: 'owner@example.test' },
          companySetupRequired: true,
          defaultLanguage: 'fr',
        })
      )
      vi.stubGlobal('fetch', setupFetch)
      const { queryClient } = await import('@/api/queryClient')
      queryClient.clear()
      const setupRender = render(
        <AuthProvider>
          <div>app-content</div>
        </AuthProvider>
      )
      expect(await screen.findByTestId('company-setup')).toBeInTheDocument()
      expect(screen.getByLabelText('[fr] Language')).toHaveValue('fr')
      expect(document.documentElement.lang).toBe('fr')

      // Switching language on Company Setup must survive a background window-focus session recheck.
      const { fireEvent } = await import('@testing-library/react')
      fireEvent.change(screen.getByLabelText('[fr] Language'), { target: { value: 'en' } })
      expect(screen.getByRole('heading')).toHaveTextContent('Set up your company')
      expect(document.documentElement.lang).toBe('en')

      const callsBeforeFocus = setupFetch.mock.calls.length
      act(() => {
        window.dispatchEvent(new Event('focus'))
      })
      await waitFor(() => expect(setupFetch.mock.calls.length).toBeGreaterThan(callsBeforeFocus))
      expect(screen.getByRole('heading')).toHaveTextContent('Set up your company')
      expect(screen.getByLabelText('Language')).toHaveValue('en')
      expect(document.documentElement.lang).toBe('en')
      setupRender.unmount()

      syncLocaleSpy.mockClear()
      const { useStore } = await import('@/store/useStore')
      useStore.setState({ activeCompanyId: 'company-1' })
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          makeBootstrapResponse(200, {
            user: { id: 'u-owner', email: 'owner@example.test' },
            companySetupRequired: false,
            defaultLanguage: 'fr',
          })
        )
      )
      queryClient.clear()
      render(
        <AuthProvider>
          <div>app-content</div>
        </AuthProvider>
      )
      expect(await screen.findByText('app-content')).toBeInTheDocument()
      expect(syncLocaleSpy).not.toHaveBeenCalled()
      useStore.setState({ activeCompanyId: null })
    } finally {
      vi.doUnmock('@/i18n')
      vi.resetModules()
      document.documentElement.lang = 'en'
      await compiled.cleanup()
    }
  })
})
