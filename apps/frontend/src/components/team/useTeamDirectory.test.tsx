import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TeamSnapshot } from '@/account/teamAccessTypes'
import { AuthContext } from '@/auth/authContext'
import { useFieldError } from '@/hooks/useFieldError'
import { DEFAULT_COMPANY_ID, resetStoreWithCompany } from '@/test/fixtures'
import { holdCalls } from '@/test/holdCalls'
import { makeAuthValue } from '@/test/MembersSectionTestKit'
import { teamQueryKey, useTeamDirectory } from './useTeamDirectory'

function makeTeam(resourceLink: { resourceId: string } | null): TeamSnapshot {
  return {
    viewerRole: 'owner',
    linkedResourceIds: resourceLink ? [resourceLink.resourceId] : [],
    ownershipCandidates: [],
    signInTrackingEnabled: false,
    resourceCandidates: [{ resourceId: 'r-bruce', label: 'Bruce Wayne' }],
  }
}

function controlTeamReads() {
  const reads = holdCalls<Response>()
  let first = true
  vi.stubGlobal(
    'fetch',
    vi.fn(() => {
      if (first) {
        first = false
        return Promise.resolve(Response.json({ data: makeTeam(null) }))
      }
      return new Promise<Response>((resolve) => reads.calls.push(resolve))
    })
  )
  return { settleNext: reads.settleNext }
}

function renderDirectoryWithErrorSlot(
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={makeAuthValue()}>{children}</AuthContext.Provider>
    </QueryClientProvider>
  )
  return renderHook(
    () => {
      const slot = useFieldError()
      const team = useTeamDirectory({
        enabled: true,
        activeCompanyId: DEFAULT_COMPANY_ID,
        fail: slot.fail,
        clear: slot.clear,
        error: slot.error,
      })
      return { slot, team }
    },
    { wrapper }
  )
}

beforeEach(async () => {
  await resetStoreWithCompany()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useTeamDirectory', () => {
  it('clears the read failure notice when a shared refetch recovers', async () => {
    const reads = controlTeamReads()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderDirectoryWithErrorSlot(queryClient)
    await waitFor(() => expect(result.current.team.directory.kind).toBe('ready'))

    act(() => {
      void result.current.team.reload()
    })
    await reads.settleNext(Response.json({ errors: [{ message: 'Unavailable' }] }, { status: 503 }))
    await waitFor(() => expect(result.current.team.directory.kind).toBe('error'))
    expect(result.current.slot.error).not.toBeNull()

    const scope = { userId: 'me', companyId: DEFAULT_COMPANY_ID, masqueradeGeneration: 0 }
    act(() => {
      void queryClient.invalidateQueries({
        queryKey: teamQueryKey(scope, DEFAULT_COMPANY_ID),
        exact: true,
      })
    })
    await reads.settleNext(Response.json({ data: makeTeam({ resourceId: 'r-bruce' }) }))
    await waitFor(() => expect(result.current.team.directory.kind).toBe('ready'))
    expect(result.current.slot.error).toBeNull()
  })

  it('keeps a refusal a member action set while the read was failing when the read recovers', async () => {
    const reads = controlTeamReads()
    const { result } = renderDirectoryWithErrorSlot()
    await waitFor(() => expect(result.current.team.directory.kind).toBe('ready'))
    act(() => {
      void result.current.team.reload()
    })
    await reads.settleNext(Response.json({ errors: [{ message: 'Unavailable' }] }, { status: 503 }))
    await waitFor(() => expect(result.current.team.directory.kind).toBe('error'))

    const refusal = 'Lois Lane cannot be approved.'
    act(() => {
      result.current.slot.fail(null, refusal)
    })
    act(() => {
      void result.current.team.reload()
    })
    await reads.settleNext(Response.json({ data: makeTeam(null) }))
    await waitFor(() => expect(result.current.team.directory.kind).toBe('ready'))
    expect(result.current.slot.error).toBe(refusal)
  })
})
