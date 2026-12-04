import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { MasqueradeBootstrapStatus } from './masqueradeApi'
import { createDeferred } from '@/test/createDeferred'
import { renderFreshProvider, makeBootstrapResponse } from '@/test/AuthProviderTestKit'

const authBootstrapMocks = vi.hoisted(() => ({
  masqueradeStatus: vi.fn<() => Promise<MasqueradeBootstrapStatus>>(async () => ({
    active: false,
    masqueradeToken: 'idle',
  })),
}))
vi.mock('./masqueradeApi', () => ({
  masqueradeApi: { status: authBootstrapMocks.masqueradeStatus },
}))

// The session check is one query: it checks every 5 minutes while a visible tab has a company open,
// when the tab becomes visible and on window focus, and it outlives every scope cache clear.

const fetchSpy = vi.fn(async (input?: RequestInfo | URL) => {
  const url = input instanceof Request ? input.url : String(input ?? '')
  if (!url.includes('/api/v1/bootstrap')) {
    throw new Error(`Unexpected auth check URL: ${url}`)
  }
  return makeBootstrapResponse(200, { user: { id: 'u1', email: 'a@b.test' } })
})
let visibility: 'visible' | 'hidden' = 'visible'

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.stubGlobal('fetch', fetchSpy)
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})

afterEach(() => {
  fetchSpy.mockClear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function mountSession() {
  const fresh = await renderFreshProvider()
  const queries = await import('@/api/queryClient')
  // The application's QueryClientProvider mounts the client, which wires visibility refetches.
  const unmountClient = (() => {
    queries.queryClient.mount()
    return () => queries.queryClient.unmount()
  })()
  const revalidatePlanning = vi.fn(async () => true)
  const view = render(
    <fresh.AuthProvider>
      <div>app-content</div>
    </fresh.AuthProvider>
  )
  expect(await screen.findByText('app-content')).toBeInTheDocument()
  fresh.useStore.setState({ revalidatePlanning })
  fetchSpy.mockClear()
  return { ...fresh, ...queries, view, revalidatePlanning, unmountClient }
}

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })

describe('AuthProvider session check', () => {
  it('checks a visible selected company every 5 minutes and stops after unmount', async () => {
    const session = await mountSession()
    try {
      act(() => session.useStore.setState({ activeCompanyId: 'a-studio' }))
      await advance(299_999)
      expect(fetchSpy).not.toHaveBeenCalled()
      await advance(1)
      expect(fetchSpy).toHaveBeenCalledOnce()
      const requestedUrl = new URL(
        fetchSpy.mock.calls[0]?.[0] instanceof Request
          ? fetchSpy.mock.calls[0][0].url
          : String(fetchSpy.mock.calls[0]?.[0] ?? ''),
        window.location.origin
      )
      expect(requestedUrl.searchParams.get('includeCompanies')).toBe('0')
      await vi.waitFor(() => expect(session.revalidatePlanning).toHaveBeenCalledOnce())

      visibility = 'hidden'
      await advance(300_000)
      expect(fetchSpy).toHaveBeenCalledOnce()

      visibility = 'visible'
      act(() => session.useStore.setState({ activeCompanyId: null }))
      await advance(600_000)
      expect(fetchSpy).toHaveBeenCalledOnce()

      act(() => session.useStore.setState({ activeCompanyId: 'a-studio' }))
      session.view.unmount()
      await advance(600_000)
      expect(fetchSpy).toHaveBeenCalledOnce()
    } finally {
      session.unmountClient()
    }
  })

  it.each([
    ['window focus', () => fireEvent.focus(window)],
    [
      'the tab becoming visible',
      () => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })),
    ],
  ])('rechecks on %s and then revalidates the open company', async (_trigger, fire) => {
    const session = await mountSession()
    try {
      act(() => session.useStore.setState({ activeCompanyId: 'a-studio' }))
      await act(async () => {
        fire()
      })
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledOnce())
      const requestedUrl = new URL(
        fetchSpy.mock.calls[0]?.[0] instanceof Request
          ? fetchSpy.mock.calls[0][0].url
          : String(fetchSpy.mock.calls[0]?.[0] ?? ''),
        window.location.origin
      )
      expect(requestedUrl.searchParams.get('includeCompanies')).toBe('0')
      await vi.waitFor(() => expect(session.revalidatePlanning).toHaveBeenCalledOnce())
    } finally {
      session.unmountClient()
    }
  })

  it('ignores focus while the tab is hidden', async () => {
    const session = await mountSession()
    try {
      visibility = 'hidden'
      await act(async () => {
        fireEvent.focus(window)
      })
      await advance(100)
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      session.unmountClient()
    }
  })

  it('sends one check when focus and visibility fire together', async () => {
    const session = await mountSession()
    try {
      act(() => {
        document.dispatchEvent(new Event('visibilitychange', { bubbles: true }))
        fireEvent.focus(window)
      })
      await advance(100)
      expect(fetchSpy).toHaveBeenCalledOnce()
    } finally {
      session.unmountClient()
    }
  })

  it('publishes the invalidation check while overlapping focus checks share the in-flight query', async () => {
    const session = await mountSession()
    const { AUTH_INVALIDATION_STORAGE_KEY } = await import('./signOut')
    const focused = createDeferred<Response>()
    const invalidated = createDeferred<Response>()
    fetchSpy.mockReturnValueOnce(focused.promise).mockReturnValueOnce(invalidated.promise)
    try {
      act(() => session.useStore.setState({ activeCompanyId: 'a-studio' }))
      fireEvent.focus(window)
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledOnce())

      await act(async () => {
        window.dispatchEvent(new StorageEvent('storage', { key: AUTH_INVALIDATION_STORAGE_KEY }))
        fireEvent.focus(window)
      })
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(2))
      await act(async () => {
        invalidated.resolve(makeBootstrapResponse(503, { errors: [{ code: 'E_UNAVAILABLE' }] }))
      })
      expect(await screen.findByRole('alert')).toBeInTheDocument()

      await act(async () => {
        focused.resolve(
          makeBootstrapResponse(200, { user: { id: 'u1', email: 'robin@example.test' } })
        )
      })
      expect(screen.queryByText('app-content')).not.toBeInTheDocument()
      expect(session.revalidatePlanning).not.toHaveBeenCalled()
      expect(fetchSpy).toHaveBeenCalledTimes(2)
    } finally {
      session.unmountClient()
    }
  })

  it('keeps the session check through every scope cache clear', async () => {
    const session = await mountSession()
    const find = () =>
      session.queryClient.getQueryCache().find({ queryKey: session.AUTH_STATUS_QUERY_KEY })
    try {
      session.clearScopedQueries(session.queryClient)
      session.clearQueryCacheForScopeChange(
        session.queryClient,
        { userId: 'u1', companyId: 'a-studio', masqueradeGeneration: 0 },
        { userId: 'u2', companyId: null, masqueradeGeneration: 0 }
      )
      expect(find()?.state.data).toMatchObject({ kind: 'pass' })
      expect(screen.getByText('app-content')).toBeInTheDocument()

      await act(async () => {
        fireEvent.focus(window)
      })
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledOnce())
    } finally {
      session.unmountClient()
    }
  })

  it('joins an in-flight boot read when a refresh fires before boot settles', async () => {
    const fresh = await renderFreshProvider()
    const queries = await import('@/api/queryClient')
    const boot = createDeferred<Response>()
    fetchSpy.mockReturnValueOnce(boot.promise)
    queries.queryClient.mount()
    try {
      render(
        <fresh.AuthProvider>
          <div>app-content</div>
        </fresh.AuthProvider>
      )
      await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledOnce())

      await act(async () => {
        fresh.useStore.setState((state) => ({
          planningAuthLossVersion: state.planningAuthLossVersion + 1,
        }))
      })
      expect(fetchSpy).toHaveBeenCalledOnce()

      await act(async () => {
        boot.resolve(
          makeBootstrapResponse(200, { user: { id: 'u1', email: 'clark@example.test' } })
        )
      })
      expect(await screen.findByText('app-content')).toBeInTheDocument()
      expect(fetchSpy).toHaveBeenCalledOnce()
    } finally {
      queries.queryClient.unmount()
    }
  })
})
