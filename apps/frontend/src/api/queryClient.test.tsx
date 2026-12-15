import { afterEach, describe, expect, it, vi } from 'vitest'
import { client, requestApi } from './queryClient'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  window.history.replaceState(null, '', '/')
})

describe('queryClient & requestApi', () => {
  it('keeps API requests rooted on same origin even from nested routes', async () => {
    let requestedUrl: string | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        requestedUrl = input instanceof Request ? input.url : input.toString()
        return Response.json({ user: { id: 'bruce' } })
      })
    )
    window.history.replaceState(null, '', '/account/')

    await client.request('api.session.show', {})
    if (requestedUrl === undefined) throw new Error('Expected fetch to be called.')
    expect(new URL(requestedUrl).pathname).toBe('/api/v1/auth/me')
  })

  it('preserves caller abort signals at the fetch boundary', async () => {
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

    await client.request('api.session.show', { signal: caller.signal })
    expect(forwardedSignal?.aborted).toBe(true)
  })

  it('returns structured refusal details and handles unreadable error bodies', async () => {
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
})
