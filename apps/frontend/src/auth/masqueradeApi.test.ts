import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { masqueradeApi } from './masqueradeApi'
import { masqueradeGrantFor } from '@/test/permissionGrants'
import { readRequestTarget } from '@/test/fetchRequests'

// Each view-as route answers through its own mock: status reads, starts and ends.
const mocks = {
  status: vi.fn<(companyId: string | undefined) => Promise<Response>>(),
  start: vi.fn<() => Promise<Response>>(),
  end: vi.fn<() => Promise<Response>>(),
}

const state = {
  companyId: 'a-studio',
  targetUserId: 'u-viewer',
  targetName: 'Selina Kyle',
  effectiveRole: 'viewer',
  ...masqueradeGrantFor('viewer'),
  startedAt: '2026-09-01T10:00:00.000Z',
  expiresAt: '2026-09-01T10:15:00.000Z',
  token: 'token-1',
}
const activeStatus = {
  active: true,
  ...state,
  masqueradeToken: state.token,
  actor: { id: 'u-actor', email: 'actor@example.test' },
}

// A 2xx answer arrives inside the `{ data }` envelope; a refusal is flat.
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(status < 300 ? { data: body } : body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  mocks.status.mockReset()
  mocks.start.mockReset()
  mocks.end.mockReset()
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(async (input, init) => {
      const { method, path } = readRequestTarget(input, init)
      if (method === 'POST') return mocks.start()
      if (method === 'DELETE') return mocks.end()
      const companyId = new URL(path, window.location.origin).searchParams.get('companyId')
      return mocks.status(companyId ?? undefined)
    })
  )
})
afterEach(() => vi.unstubAllGlobals())

describe('masqueradeApi', () => {
  it('decodes status transported by the account api', async () => {
    mocks.status.mockResolvedValue(json(activeStatus))

    await expect(masqueradeApi.status('a-studio')).resolves.toEqual(activeStatus)
    expect(mocks.status).toHaveBeenCalledWith('a-studio')
  })

  it('accepts the backend-selected company when a cold status request has no local company', async () => {
    mocks.status.mockResolvedValue(json(activeStatus))
    await expect(masqueradeApi.status()).resolves.toEqual(activeStatus)
    expect(mocks.status).toHaveBeenCalledWith(undefined)
  })

  it('surfaces server-authored errors for start, status, and end', async () => {
    mocks.start.mockResolvedValue(json({ errors: [{ message: 'Start denied.' }] }, 403))
    mocks.status.mockResolvedValue(json({ errors: [{ message: 'Status unavailable.' }] }, 503))
    mocks.end.mockResolvedValue(json({ errors: [{ message: 'End denied.' }] }, 403))

    await expect(masqueradeApi.start('a-studio', 'u-viewer')).rejects.toThrow('Start denied.')
    await expect(masqueradeApi.status()).rejects.toThrow('Status unavailable.')
    await expect(masqueradeApi.end('token-1', 'explicit')).rejects.toThrow('End denied.')
  })

  it('retains the existing fallback when the server error body is unusable', async () => {
    mocks.status.mockResolvedValue(new Response(null, { status: 503 }))

    await expect(masqueradeApi.status()).rejects.toThrow(
      'View as member status could not be read (503).'
    )
  })

  it('surfaces a decoded error when a successful response has no valid masquerade state', async () => {
    mocks.start.mockResolvedValue(json({ errors: [{ message: 'Start state unavailable.' }] }))
    mocks.status.mockResolvedValue(json({ errors: [{ message: 'Status state unavailable.' }] }))

    await expect(masqueradeApi.start('a-studio', 'u-viewer')).rejects.toThrow(
      'Start state unavailable.'
    )
    await expect(masqueradeApi.status()).rejects.toThrow('Status state unavailable.')
  })

  it.each([
    ['an empty company id', { companyId: '' }],
    ['a non-string company name', { companyName: 42 }],
    ['an empty target user id', { targetUserId: '' }],
    ['an empty token', { token: '' }],
    ['an invalid timestamp', { startedAt: '2026-02-30T10:00:00.000Z' }],
    ['no permission list', { permissions: undefined }],
    ['a non-string permission key', { permissions: [1] }],
    ['a non-boolean private-name flag', { canSeePrivateNames: 'no' }],
  ])('rejects active state with %s', async (_description, change) => {
    mocks.status.mockResolvedValue(json({ ...activeStatus, ...change }))

    await expect(masqueradeApi.status()).rejects.toThrow(
      'The server returned an invalid masquerade status.'
    )
  })

  it.each([
    ['missing state fields', {}],
    ['a non-string company id', { ...state, companyId: 1 }],
    ['an unsupported role', { ...state, effectiveRole: 'auditor' }],
  ])('rejects active state with %s', async (_description, malformedState) => {
    mocks.status.mockResolvedValue(
      json({
        active: true,
        ...malformedState,
        actor: activeStatus.actor,
      })
    )

    await expect(masqueradeApi.status()).rejects.toThrow(
      'The server returned an invalid masquerade status.'
    )
  })

  it('rejects array response bodies for status and start', async () => {
    mocks.status.mockResolvedValue(json([]))
    mocks.start.mockResolvedValue(json([]))

    await expect(masqueradeApi.status()).rejects.toThrow(
      'The server returned an invalid masquerade status.'
    )
    await expect(masqueradeApi.start('a-studio', 'u-viewer')).rejects.toThrow(
      'The server returned an invalid masquerade state.'
    )
  })

  it('preserves an optional company name when supplied', async () => {
    mocks.status.mockResolvedValueOnce(json({ ...activeStatus, companyName: 'Wayne Enterprises' }))
    await expect(masqueradeApi.status()).resolves.toEqual({
      ...activeStatus,
      companyName: 'Wayne Enterprises',
    })

    mocks.status.mockResolvedValueOnce(json({ ...activeStatus, companyName: null }))
    await expect(masqueradeApi.status()).resolves.toEqual({ ...activeStatus, companyName: null })
  })

  it('preserves an empty target name', async () => {
    mocks.status.mockResolvedValue(json({ ...activeStatus, targetName: '' }))

    await expect(masqueradeApi.status()).resolves.toEqual({ ...activeStatus, targetName: '' })
  })

  it('requires a current idle context token from inactive status', async () => {
    mocks.status.mockResolvedValue(json({ active: false, masqueradeToken: 'idle-context' }))
    await expect(masqueradeApi.status()).resolves.toEqual({
      active: false,
      masqueradeToken: 'idle-context',
    })

    mocks.status.mockResolvedValue(json({ active: false, masqueradeToken: null }))
    await expect(masqueradeApi.status()).resolves.toEqual({ active: false, masqueradeToken: null })

    mocks.status.mockResolvedValue(json({ active: false }))
    await expect(masqueradeApi.status()).rejects.toThrow(
      'The server returned an invalid masquerade status.'
    )
  })

  it.each([undefined, null, { id: 'u-actor' }, { id: '', email: 'actor@example.test' }])(
    'rejects an active status whose actor is %j',
    async (actor) => {
      mocks.status.mockResolvedValue(json({ ...activeStatus, actor }))
      await expect(masqueradeApi.status()).rejects.toThrow(
        'The server returned an invalid masquerade actor.'
      )
    }
  )

  it('rejects a status whose active context proof differs from the active mode token', async () => {
    mocks.status.mockResolvedValue(json({ ...activeStatus, masqueradeToken: 'stale-context' }))
    await expect(masqueradeApi.status()).rejects.toThrow(
      'The server returned an invalid masquerade status.'
    )
  })
})
