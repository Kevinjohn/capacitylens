import { createElement } from 'react'
import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TeamMember } from '@/account/teamAccessTypes'
import { createDeferred } from '@/test/createDeferred'
import { useMemberResourceLinkRequests } from './useMemberResourceLinkRequest'

const member: TeamMember = {
  userId: 'ed',
  role: 'editor',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  name: 'Clark Kent',
  email: 'ed@x.io',
  signInConfirmed: null,
  isSelf: false,
  ownershipCandidate: false,
  needsApproval: false,
  manage: true,
  mayMasquerade: true,
  resourceLink: null,
}

function makeWrapper() {
  const queryClient = new QueryClient()
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children)
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useMemberResourceLinkRequest', () => {
  it('stays pending until both the mutation and directory reload settle, then announces success', async () => {
    const reloadDeferred = createDeferred<boolean>()
    const reload = vi.fn(() => reloadDeferred.promise)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ data: { resourceId: 'r-bruce', revision: 'rev-2' } }))
    )

    const { result } = renderHook(
      () => useMemberResourceLinkRequests({ companyId: 'a-studio', reload })(member),
      { wrapper: makeWrapper() }
    )

    act(() => result.current.change('r-bruce'))
    expect(result.current.pending).toBe(true)
    await waitFor(() => expect(reload).toHaveBeenCalledOnce())
    expect(result.current.pending).toBe(true)

    await act(async () => reloadDeferred.resolve(true))
    await waitFor(() => expect(result.current.pending).toBe(false))
    expect(result.current.statusMessage).toBe('Resource link updated.')
    expect(result.current.error).toBeNull()
  })

  it('reports an uncertain outcome on 409 conflict and reloads the directory', async () => {
    const reload = vi.fn(async () => true)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          { errors: [{ code: 'E_CONFLICT', message: 'Link changed concurrently.' }] },
          { status: 409 }
        )
      )
    )

    const { result } = renderHook(
      () => useMemberResourceLinkRequests({ companyId: 'a-studio', reload })(member),
      { wrapper: makeWrapper() }
    )

    act(() => result.current.change('r-bruce'))
    await waitFor(() => expect(result.current.pending).toBe(false))
    expect(reload).toHaveBeenCalledOnce()
    expect(result.current.error).not.toBeNull()
  })

  it('resets per-member state when the company changes', () => {
    const reload = vi.fn(async () => true)
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {}))
    )

    const { result, rerender } = renderHook(
      ({ companyId }) => useMemberResourceLinkRequests({ companyId, reload })(member),
      { initialProps: { companyId: 'a-studio' as string | null }, wrapper: makeWrapper() }
    )

    act(() => result.current.change('r-bruce'))
    expect(result.current.pending).toBe(true)

    rerender({ companyId: 'a-loft' })
    expect(result.current.pending).toBe(false)
    expect(result.current.error).toBeNull()
  })
})
