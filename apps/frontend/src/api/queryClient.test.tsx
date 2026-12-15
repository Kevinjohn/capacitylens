import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  api,
  clearQueryCacheForScopeChange,
  client,
  buildScopeQueryKey,
  invalidateInactiveReads,
  requestApi,
  scopedQueryOptions,
} from './queryClient'
import { registry } from '@capacitylens/backend/registry'
import { setMasqueradeToken } from './masqueradeToken'
import { createRequestLog, readFetchCalls } from '@/test/fetchRequests'
import { API_BULK_TIMEOUT_MS, API_REQUEST_TIMEOUT_MS } from '@/api/fetchApi'

describe('same-origin API requests', () => {
  it('keeps API requests rooted when the browser is on a nested account route', async () => {
    let requestedUrl: string | undefined
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrl = input instanceof Request ? input.url : input.toString()
      return Response.json({ user: { id: 'bruce' } })
    })
    vi.stubGlobal('fetch', fetch)
    window.history.replaceState(null, '', '/account/')

    try {
      await client.request('api.session.show', {})
      if (requestedUrl === undefined) throw new Error('API request did not reach fetch.')
      expect(new URL(requestedUrl).pathname).toBe('/api/v1/auth/me')
    } finally {
      vi.unstubAllGlobals()
      window.history.replaceState(null, '', '/')
    }
  })
  it('sends every request to the page origin even when an old API origin variable is set', async () => {
    vi.stubEnv('VITE_CAPACITYLENS_API', 'https://api.example.test')
    vi.resetModules()
    const requested: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        requested.push(input instanceof Request ? input.url : input.toString())
        return Response.json({ data: [] })
      })
    )
    try {
      const fresh = await import('./queryClient')
      await fresh.requestApi('api.session.show', {})
      await fresh.requestApi('api.admission_requests.index', {
        query: { status: 'pending' },
      })
      expect(requested.map((url) => new URL(url).origin)).toEqual([
        window.location.origin,
        window.location.origin,
      ])
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
      vi.resetModules()
    }
  })
  it("preserves a generated request's caller abort signal at the timeout boundary", async () => {
    const caller = new AbortController()
    let forwardedSignal: AbortSignal | null | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        forwardedSignal = init?.signal
        caller.abort()
        return Response.json({ user: { id: 'bruce' } })
      })
    )
    try {
      await client.request('api.session.show', { signal: caller.signal })
      expect(forwardedSignal).toBeInstanceOf(AbortSignal)
      expect(forwardedSignal?.aborted).toBe(true)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('requestApi', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('returns a refusal with its status and first error entry', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          { errors: [{ code: 'E_FORBIDDEN', message: 'Not allowed.' }] },
          { status: 403 }
        )
      )
    )
    await expect(requestApi('api.session.show', {})).resolves.toEqual({
      ok: false,
      failure: {
        status: 403,
        code: 'E_FORBIDDEN',
        message: 'Not allowed.',
        body: { errors: [{ code: 'E_FORBIDDEN', message: 'Not allowed.' }] },
      },
    })
  })

  it('keeps the status of a refusal whose body is unreadable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('{', { status: 503, headers: { 'content-type': 'application/json' } })
      )
    )
    await expect(requestApi('api.session.show', {})).resolves.toEqual({
      ok: false,
      failure: { status: 503, code: undefined, message: undefined, body: null },
    })
  })

  it('returns the decoded success body with its status and headers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          { data: { companyId: 'wayne' } },
          { status: 201, headers: { 'x-capacitylens-audit-warning': 'true' } }
        )
      )
    )
    const result = await requestApi('api.session.show', {})
    if (!result.ok) throw new Error('Expected a success')
    expect(result.status).toBe(201)
    expect(result.data).toEqual({ data: { companyId: 'wayne' } })
    expect(result.headers.get('x-capacitylens-audit-warning')).toBe('true')
  })

  it('refuses a success whose body is unreadable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('{', { status: 200, headers: { 'content-type': 'application/json' } })
      )
    )
    await expect(requestApi('api.session.show', {})).rejects.toThrow(
      'The server returned an invalid response.'
    )
  })

  it('sends the named route with its parameters, query and JSON body', async () => {
    const requests: { request: Request; body: string }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (input instanceof Request) requests.push({ request: input, body: await input.text() })
        return new Response(null, { status: 204 })
      })
    )
    await requestApi('api.members.update', {
      params: { companyId: 'wayne', userId: 'bruce' },
      body: { role: 'admin' },
    })
    await requestApi('api.bootstrap.show', {
      query: { companyId: 'wayne', includeCompanies: '0' },
    })
    const [update, bootstrap] = requests
    expect(update?.request.method).toBe('PUT')
    expect(new URL(update?.request.url ?? '').pathname).toBe(
      '/api/v1/companies/wayne/members/bruce'
    )
    expect(update?.request.headers.get('content-type')).toBe('application/json')
    expect(JSON.parse(update?.body ?? '')).toEqual({ role: 'admin' })
    expect(new URL(bootstrap?.request.url ?? '').search).toBe('?companyId=wayne&includeCompanies=0')
  })

  it('sends session and company-list reads with credentials and the caller signal', async () => {
    const requests = createRequestLog()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.record(input, init)
        return Response.json({ data: [] })
      })
    )
    const controller = new AbortController()
    await requestApi('api.session.show', { signal: controller.signal })
    await requestApi('api.companies.index', { signal: controller.signal })

    const sent = await requests.read()
    expect(sent.map(({ path, method, credentials }) => ({ path, method, credentials }))).toEqual([
      { path: '/api/v1/auth/me', method: 'GET', credentials: 'include' },
      { path: '/api/v1/companies', method: 'GET', credentials: 'include' },
    ])
    controller.abort()
    expect(sent.map(({ signal }) => signal.aborted)).toEqual([true, true])
  })

  it('returns a JSON null success body as a value, not as an unreadable answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(null))
    )
    await expect(requestApi('api.session.show', {})).resolves.toMatchObject({
      ok: true,
      status: 200,
      data: null,
    })
  })

  it('has Ky hand the request deadline and response observer to the fetch hook', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    const observed: Response[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ data: {} }, { status: 201 }))
    )
    try {
      await client.request('api.session.show', {
        apiTimeoutMs: 4321,
        apiOnResponse: (response: Response) => observed.push(response),
      } as never)
      expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([4321])
      expect(observed.map((response) => response.status)).toEqual([201])
    } finally {
      timeout.mockRestore()
    }
  })

  it('throws the native fetch failure when no response arrives', async () => {
    const failure = new TypeError('Failed to fetch')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw failure
      })
    )
    await expect(requestApi('api.session.show', {})).rejects.toBe(failure)
  })

  it('applies the requested deadline instead of the interactive one', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ data: {} }))
    )
    try {
      await requestApi('api.session.show', {})
      await requestApi('api.session.show', {}, API_BULK_TIMEOUT_MS)
      expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([
        API_REQUEST_TIMEOUT_MS,
        API_BULK_TIMEOUT_MS,
      ])
    } finally {
      timeout.mockRestore()
    }
  })
})

describe('generated route queries', () => {
  const scope = { userId: 'bruce', companyId: 'wayne', masqueradeGeneration: 3 }
  const archiveRead = () =>
    scopedQueryOptions(
      api.api.planningArchive.show.queryOptions(
        { params: { companyId: 'wayne' } },
        { retry: false, tuyau: { abortOnUnmount: true } }
      ),
      scope,
      ['editor', 'access-key', 7]
    )

  it('sends the current view-as-member proof and the query signal on every read', async () => {
    const fetch = vi.fn(async () => Response.json({ companyId: 'wayne', rows: [] }))
    vi.stubGlobal('fetch', fetch)
    setMasqueradeToken('1.0123456789abcdef0123456789abcdef')
    try {
      const cache = new QueryClient()
      await cache.fetchQuery(archiveRead())
      const [read] = await readFetchCalls(fetch)
      expect(read?.path).toBe('/api/v1/companies/wayne/planning/archive')
      expect(read?.headers.get('X-Masquerade-Context')).toBe('1.0123456789abcdef0123456789abcdef')
      expect(read?.signal).toBeInstanceOf(AbortSignal)
    } finally {
      setMasqueradeToken(null)
      vi.unstubAllGlobals()
    }
  })

  it('sends the current view-as-member proof on every unsafe route in the registry', async () => {
    // The server refuses an unsafe request without the current proof (contextEnforcement 'enforce').
    const unsafe = Object.entries(registry.routes).filter(([, route]) =>
      route.methods.some((method) => !['GET', 'HEAD', 'OPTIONS'].includes(method))
    )
    const requests = createRequestLog()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.record(input, init)
        return new Response(null, { status: 204 })
      })
    )
    setMasqueradeToken('1.0123456789abcdef0123456789abcdef')
    try {
      for (const [name, route] of unsafe) {
        const params = Object.fromEntries(
          route.tokens.filter(([type]) => type === 1).map(([, param]) => [param, 'wayne'])
        )
        await client.request(name as never, { params, body: {} } as never).safe()
      }
      const sent = await requests.read()
      expect(sent.map(({ method, path }) => `${method} ${path}`)).toEqual(
        unsafe.map(([, route]) => `${route.methods[0]} ${route.pattern.replace(/:\w+/g, 'wayne')}`)
      )
      for (const request of sent) {
        expect(request.headers.get('X-Masquerade-Context'), request.path).toBe(
          '1.0123456789abcdef0123456789abcdef'
        )
      }
    } finally {
      setMasqueradeToken(null)
      vi.unstubAllGlobals()
    }
  })

  it('keys the read by identity scope first, then route, then the caller projection', () => {
    expect(archiveRead().queryKey).toEqual([
      ...buildScopeQueryKey(scope, []),
      ...api.api.planningArchive.show.queryKey({ params: { companyId: 'wayne' } }),
      'editor',
      'access-key',
      7,
    ])
  })

  it('marks only the archive read stale', async () => {
    const cache = new QueryClient()
    const archive = archiveRead().queryKey
    const team = buildScopeQueryKey(
      scope,
      api.api.team.show.queryKey({ params: { companyId: 'wayne' } })
    )
    for (const key of [archive, team]) cache.setQueryData(key, 'cached')
    await invalidateInactiveReads(cache)
    const stale = (key: readonly unknown[]) => cache.getQueryState(key)?.isInvalidated
    expect([stale(archive), stale(team)]).toEqual([true, false])
  })
})

describe('account query cache scope', () => {
  it('partitions route keys by user, company, and masquerade generation', () => {
    expect(
      buildScopeQueryKey({ userId: 'bruce', companyId: 'wayne', masqueradeGeneration: 2 }, [
        'api.members.index',
        { params: { companyId: 'wayne' } },
      ] as const)
    ).toEqual([
      'capacitylens',
      'bruce',
      'wayne',
      2,
      'api.members.index',
      { params: { companyId: 'wayne' } },
    ])
  })

  it.each([
    [
      'user',
      { userId: 'bruce', companyId: 'wayne', masqueradeGeneration: 0 },
      { userId: 'alfred', companyId: 'wayne', masqueradeGeneration: 0 },
    ],
    [
      'company',
      { userId: 'bruce', companyId: 'wayne', masqueradeGeneration: 0 },
      { userId: 'bruce', companyId: 'stark', masqueradeGeneration: 0 },
    ],
    [
      'masquerade generation',
      { userId: 'bruce', companyId: 'wayne', masqueradeGeneration: 1 },
      { userId: 'bruce', companyId: 'wayne', masqueradeGeneration: 2 },
    ],
  ])('clears data when the %s changes', (_label, previous, next) => {
    const queryClient = new QueryClient()
    queryClient.setQueryData(['private'], { name: 'Wayne Enterprises' })

    expect(clearQueryCacheForScopeChange(queryClient, previous, next)).toBe(true)
    expect(queryClient.getQueryData(['private'])).toBeUndefined()
  })

  it('keeps cached data when the entire identity scope is unchanged', () => {
    const queryClient = new QueryClient()
    const scope = { userId: 'bruce', companyId: 'wayne', masqueradeGeneration: 1 } as const
    queryClient.setQueryData(['private'], { name: 'Wayne Enterprises' })

    expect(clearQueryCacheForScopeChange(queryClient, scope, scope)).toBe(false)
    expect(queryClient.getQueryData(['private'])).toEqual({ name: 'Wayne Enterprises' })
  })
})

describe('QueryCacheLifecycle', () => {
  it('clears private results across user, company, and masquerade transitions', async () => {
    const { act, render } = await import('@testing-library/react')
    const { AuthContext } = await import('@/auth/authContext')
    const { useStore } = await import('@/store/useStore')
    const { QueryCacheLifecycle } = await import('./QueryCacheLifecycle')
    const cache = new QueryClient()
    const authValue = (id: string | null) => ({
      user: id ? { id } : null,
      refreshAuth: async () => {},
      signOut: async () => {},
    })
    useStore.setState({ activeCompanyId: null, masquerade: { kind: 'inactive' } })
    const tree = (userId: string | null) => (
      <QueryClientProvider client={cache}>
        <AuthContext.Provider value={authValue(userId)}>
          <QueryCacheLifecycle />
        </AuthContext.Provider>
      </QueryClientProvider>
    )
    const { rerender, unmount } = render(tree('bruce'))
    const seed = () => cache.setQueryData(['private'], 'sensitive data')
    const expectCleared = () => expect(cache.getQueryData(['private'])).toBeUndefined()

    seed()
    rerender(tree('alfred'))
    expectCleared()

    seed()
    await act(async () => useStore.setState({ activeCompanyId: 'wayne' }))
    expectCleared()

    seed()
    await act(async () =>
      useStore.setState({
        masquerade: {
          kind: 'active',
          generation: 1,
          state: {
            companyId: 'wayne',
            targetUserId: 'target',
            targetName: 'Selina Kyle',
            effectiveRole: 'viewer',
            permissions: [],
            canSeePrivateNames: false,
            canSeeTimeOffNote: false,
            startedAt: '2026-09-01T10:00:00.000Z',
            expiresAt: '2999-09-01T10:15:00.000Z',
            token: 'test-token',
          },
        },
      })
    )
    expectCleared()

    unmount()
    const remounted = render(tree('alfred'))
    seed()
    remounted.unmount()
    render(tree('bruce'))
    expectCleared()
    useStore.setState({ activeCompanyId: null, masquerade: { kind: 'inactive' } })
  })
})
