import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { TeamSnapshot } from '@/account/teamAccessApi'
import { AuthContext } from '@/auth/authContext'
import { useFieldError } from '@/hooks/useFieldError'
import type { FieldError } from '@/hooks/useFieldError'
import { DEFAULT_COMPANY_ID, resetStoreWithCompany } from '@/test/fixtures'
import { holdCalls } from '@/test/holdCalls'
import { makeAuthValue } from '@/test/MembersSectionTestKit'
import { teamQueryKey, useTeamDirectory } from './useTeamDirectory'
import { withTeamPageFields } from '@/test/teamPageFields'

type TeamRead = Awaited<ReturnType<typeof teamAccessApi.getTeam>>

function makeTeam(resourceLink: { resourceId: string; revision: string } | null): TeamSnapshot {
  return withTeamPageFields({
    signInTrackingEnabled: false,
    resourceCandidates: [{ resourceId: 'r-bruce', label: 'Bruce Wayne' }],
    members: [
      {
        userId: 'ed',
        role: 'editor',
        status: 'active',
        manage: true,
        mayMasquerade: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        name: 'Clark Kent',
        email: 'ed@x.io',
        signInConfirmed: null,
        isSelf: false,
        ownershipCandidate: false,
        needsApproval: false,
        resourceLink: resourceLink
          ? { resourceName: null, resourceStatus: 'active', ...resourceLink }
          : null,
      },
    ],
    invites: [],
    admissionRequests: [],
  })
}

// Resolves the first team read at once and holds every later read until the test settles it.
function controlTeamReads() {
  const reads = holdCalls<TeamRead>()
  const getTeam = vi
    .spyOn(teamAccessApi, 'getTeam')
    .mockResolvedValueOnce({ kind: 'ok', status: 200, value: makeTeam(null) })
    .mockImplementation(() => new Promise((resolve) => reads.calls.push(resolve)))
  return { getTeam, settleNext: reads.settleNext }
}

function renderDirectory(
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  callbacks: { fail?: FieldError['fail']; clear?: FieldError['clear'] } = {}
) {
  const fail: FieldError['fail'] = callbacks.fail ?? vi.fn<FieldError['fail']>()
  const clear: FieldError['clear'] = callbacks.clear ?? vi.fn<FieldError['clear']>()
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={makeAuthValue()}>{children}</AuthContext.Provider>
    </QueryClientProvider>
  )
  return renderHook(
    () => useTeamDirectory({ enabled: true, activeCompanyId: DEFAULT_COMPANY_ID, fail, clear }),
    { wrapper }
  )
}

// Wires the hook to a real error slot, as the Team & access screen does.
function renderDirectoryWithErrorSlot() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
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
})

describe('useTeamDirectory read generations', () => {
  it('accepts a requested generation only from its successful team read', async () => {
    const reads = controlTeamReads()
    const { result } = renderDirectory()
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))
    const accepted = result.current.acceptedReadGeneration

    let failedGeneration = 0
    act(() => {
      failedGeneration = result.current.reload()
    })
    expect(failedGeneration).toBeGreaterThan(accepted)
    await reads.settleNext({ kind: 'rejected', status: 500, message: null })
    await waitFor(() => expect(result.current.directory.kind).toBe('error'))
    expect(result.current.acceptedReadGeneration).toBe(accepted)

    let retryGeneration = 0
    act(() => {
      retryGeneration = result.current.reload()
    })
    expect(retryGeneration).toBeGreaterThan(failedGeneration)
    const linked = { resourceId: 'r-bruce', revision: 'rev-2' }
    await reads.settleNext({ kind: 'ok', status: 200, value: makeTeam(linked) })
    await waitFor(() => expect(result.current.acceptedReadGeneration).toBe(retryGeneration))
    expect(result.current.directory).toMatchObject({
      kind: 'ready',
      snapshot: { members: [{ resourceLink: linked }] },
    })
  })

  it('keeps the accepted generation when another snapshot replacement arrives first', async () => {
    const reads = controlTeamReads()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderDirectory(queryClient)
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))
    const accepted = result.current.acceptedReadGeneration

    let requested = 0
    act(() => {
      requested = result.current.reload()
    })
    const replaced = makeTeam({ resourceId: 'r-bruce', revision: 'rev-2' })
    const scope = { userId: 'me', companyId: DEFAULT_COMPANY_ID, masqueradeGeneration: 0 }
    act(() => {
      queryClient.setQueryData(teamQueryKey(scope, DEFAULT_COMPANY_ID), replaced)
    })
    // The query cache notifies its observers on the next task.
    await waitFor(() =>
      expect(result.current.directory).toMatchObject({ snapshot: { members: replaced.members } })
    )
    expect(result.current.acceptedReadGeneration).toBe(accepted)

    await reads.settleNext({ kind: 'ok', status: 200, value: replaced })
    await waitFor(() => expect(result.current.acceptedReadGeneration).toBe(requested))
  })

  it('does not accept a reload that an unknown-outcome reconciliation cancels', async () => {
    const reads = controlTeamReads()
    const { result } = renderDirectory()
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))
    const accepted = result.current.acceptedReadGeneration

    let requested = 0
    act(() => {
      requested = result.current.reload()
    })
    await waitFor(() => expect(reads.getTeam).toHaveBeenCalledTimes(2))
    let reconciliation: Promise<TeamRead> | undefined
    await act(async () => {
      reconciliation = result.current.reconcileDirectory()
      await Promise.resolve()
    })
    await waitFor(() => expect(reads.getTeam).toHaveBeenCalledTimes(3))
    // The cancelled reload left the pre-change snapshot in place, so its generation still waits.
    expect(result.current.acceptedReadGeneration).toBe(accepted)
    expect(result.current.directory).toMatchObject({
      snapshot: { members: [{ resourceLink: null }] },
    })

    // The cancelled read's answer is discarded; the reconciliation's own read serves the reload.
    const linked = { resourceId: 'r-bruce', revision: 'rev-2' }
    await reads.settleNext({ kind: 'ok', status: 200, value: makeTeam(null) })
    await reads.settleNext({ kind: 'ok', status: 200, value: makeTeam(linked) })
    await act(async () => {
      await reconciliation
    })
    await waitFor(() => expect(result.current.acceptedReadGeneration).toBe(requested))
    expect(result.current.directory).toMatchObject({
      kind: 'ready',
      snapshot: { members: [{ resourceLink: linked }] },
    })
  })

  it('reads again for a cancelled reload when the reconciliation read fails', async () => {
    const reads = controlTeamReads()
    const { result } = renderDirectory()
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))

    let requested = 0
    act(() => {
      requested = result.current.reload()
    })
    await waitFor(() => expect(reads.getTeam).toHaveBeenCalledTimes(2))
    let reconciliation: Promise<TeamRead> | undefined
    await act(async () => {
      reconciliation = result.current.reconcileDirectory()
      await Promise.resolve()
    })
    await waitFor(() => expect(reads.getTeam).toHaveBeenCalledTimes(3))
    await reads.settleNext({ kind: 'ok', status: 200, value: makeTeam(null) })
    await reads.settleNext({ kind: 'rejected', status: 503, message: null })
    await act(async () => {
      await reconciliation
    })
    expect(result.current.acceptedReadGeneration).toBeLessThan(requested)

    await waitFor(() => expect(reads.getTeam).toHaveBeenCalledTimes(4))
    const linked = { resourceId: 'r-bruce', revision: 'rev-2' }
    await reads.settleNext({ kind: 'ok', status: 200, value: makeTeam(linked) })
    await waitFor(() => expect(result.current.acceptedReadGeneration).toBeGreaterThan(requested))
    expect(result.current.directory).toMatchObject({
      kind: 'ready',
      snapshot: { members: [{ resourceLink: linked }] },
    })
  })

  // A revisit within the cache lifetime must not accept a cached read from an earlier visit.
  it('requests a generation that a remount cannot satisfy from the shared query cache', async () => {
    const reads = controlTeamReads()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const firstVisit = renderDirectory(queryClient)
    await waitFor(() => expect(firstVisit.result.current.directory.kind).toBe('ready'))
    act(() => {
      firstVisit.result.current.reload()
    })
    await reads.settleNext({ kind: 'ok', status: 200, value: makeTeam(null) })
    firstVisit.unmount()

    const secondVisit = renderDirectory(queryClient)
    await waitFor(() => expect(secondVisit.result.current.directory.kind).toBe('ready'))
    const callsBeforeReload = reads.getTeam.mock.calls.length
    let requested = 0
    act(() => {
      requested = secondVisit.result.current.reload()
    })
    await waitFor(() => expect(reads.getTeam.mock.calls.length).toBeGreaterThan(callsBeforeReload))
    expect(secondVisit.result.current.acceptedReadGeneration).toBeLessThan(requested)

    const linked = { resourceId: 'r-bruce', revision: 'rev-2' }
    await reads.settleNext({ kind: 'ok', status: 200, value: makeTeam(linked) })
    await reads.settleNext({ kind: 'ok', status: 200, value: makeTeam(linked) })
    await waitFor(() => expect(secondVisit.result.current.acceptedReadGeneration).toBe(requested))
  })

  it('advances the accepted generation and clears the read failure notice when a shared refetch recovers', async () => {
    const reads = controlTeamReads()
    const { result } = renderDirectoryWithErrorSlot()
    await waitFor(() => expect(result.current.team.directory.kind).toBe('ready'))

    let failedGeneration = 0
    act(() => {
      failedGeneration = result.current.team.reload()
    })
    await reads.settleNext({ kind: 'rejected', status: 503, message: null })
    await waitFor(() => expect(result.current.team.directory.kind).toBe('error'))
    expect(result.current.slot.error).not.toBeNull()
    expect(result.current.team.acceptedReadGeneration).toBeLessThan(failedGeneration)

    // External sibling recovery (for example AdmissionRequestsPanel Retry or reloadInvites)
    // invalidates the same shared team query without going through reload().
    act(() => {
      void result.current.team.reloadInvites()
    })
    const linked = { resourceId: 'r-bruce', revision: 'rev-2' }
    await reads.settleNext({ kind: 'ok', status: 200, value: makeTeam(linked) })
    await waitFor(() => expect(result.current.team.directory.kind).toBe('ready'))
    await waitFor(() => expect(result.current.team.acceptedReadGeneration).toBe(failedGeneration))
    expect(result.current.slot.error).toBeNull()
  })

  it('keeps a refusal a member action set while the read was failing when the read recovers', async () => {
    const reads = controlTeamReads()
    const { result } = renderDirectoryWithErrorSlot()
    await waitFor(() => expect(result.current.team.directory.kind).toBe('ready'))
    act(() => {
      result.current.team.reload()
    })
    await reads.settleNext({ kind: 'rejected', status: 503, message: null })
    await waitFor(() => expect(result.current.team.directory.kind).toBe('error'))

    // A member action reports its refusal and then rereads, as Approve access does.
    const refusal = 'Lois Lane cannot be approved.'
    act(() => {
      result.current.slot.fail(null, refusal)
    })
    act(() => {
      result.current.team.reload()
    })
    await reads.settleNext({ kind: 'ok', status: 200, value: makeTeam(null) })
    await waitFor(() => expect(result.current.team.directory.kind).toBe('ready'))
    expect(result.current.slot.error).toBe(refusal)
  })

  it('refuses applyTeamPatch while reconcileDirectory is in flight so reconciliation is not superseded', async () => {
    const reads = controlTeamReads()
    const { result } = renderDirectoryWithErrorSlot()
    await waitFor(() => expect(result.current.team.directory.kind).toBe('ready'))

    let reconcilePromise!: ReturnType<typeof result.current.team.reconcileDirectory>
    act(() => {
      reconcilePromise = result.current.team.reconcileDirectory()
    })
    await waitFor(() => expect(reads.getTeam).toHaveBeenCalledTimes(2))

    // A concurrent cache patch must return false instead of bumping dataUpdateCount and
    // causing reconcileDirectory to discard its fresh server snapshot.
    const patchedDuringReconcile = result.current.team.applyTeamPatch((current) => ({
      ...current,
      invites: [],
    }))
    expect(patchedDuringReconcile).toBe(false)

    const reconciledLink = { resourceId: 'r-bruce', revision: 'rev-9' }
    await reads.settleNext({ kind: 'ok', status: 200, value: makeTeam(reconciledLink) })
    await act(async () => {
      await reconcilePromise
    })

    // The query cache notifies its observers on the next task.
    await waitFor(() =>
      expect(result.current.team.directory).toMatchObject({
        kind: 'ready',
        snapshot: { members: [{ resourceLink: reconciledLink }] },
      })
    )
    expect(result.current.team.applyTeamPatch((current) => current)).toBe(true)
  })
})

function holdRead() {
  let resolve: (read: TeamRead) => void = () => {}
  const promise = new Promise<TeamRead>((settle) => {
    resolve = settle
  })
  return { promise, resolve }
}

const okTeam = (signInTrackingEnabled: boolean): TeamRead => ({
  kind: 'ok',
  status: 200,
  value: { ...makeTeam(null), signInTrackingEnabled },
})

function renderPagedDirectory(initialProps: { search: string; activePage: number }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={makeAuthValue()}>{children}</AuthContext.Provider>
    </QueryClientProvider>
  )
  const view = renderHook(
    ({ search, activePage }: { search: string; activePage: number }) =>
      useTeamDirectory({
        enabled: true,
        activeCompanyId: DEFAULT_COMPANY_ID,
        memberQuery: { active: { search, page: activePage }, suspended: { search: '', page: 1 } },
        fail: vi.fn<FieldError['fail']>(),
      }),
    { wrapper, initialProps }
  )
  return { ...view, queryClient }
}

describe('useTeamDirectory member pages', () => {
  it('accepts a reload requested from the page shown before a page change', async () => {
    const getTeam = vi
      .spyOn(teamAccessApi, 'getTeam')
      .mockResolvedValue({ kind: 'ok', status: 200, value: makeTeam(null) })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={makeAuthValue()}>{children}</AuthContext.Provider>
      </QueryClientProvider>
    )
    const { result, rerender } = renderHook(
      ({ activePage }: { activePage: number }) =>
        useTeamDirectory({
          enabled: true,
          activeCompanyId: DEFAULT_COMPANY_ID,
          memberQuery: {
            active: { search: '', page: activePage },
            suspended: { search: '', page: 1 },
          },
          fail: vi.fn<FieldError['fail']>(),
        }),
      { wrapper, initialProps: { activePage: 1 } }
    )
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))
    // A request started on page 1 keeps this callback, as a resource link change does.
    const reloadFromFirstPage = result.current.reload

    rerender({ activePage: 2 })
    await waitFor(() => expect(result.current.showingPreviousPage).toBe(false))
    const readsBefore = getTeam.mock.calls.length

    let generation = 0
    act(() => {
      generation = reloadFromFirstPage()
    })

    await waitFor(() => expect(result.current.acceptedReadGeneration).toBe(generation))
    expect(getTeam.mock.calls.length).toBeGreaterThan(readsBefore)
    expect(getTeam.mock.calls.at(-1)?.[1]?.memberQuery?.active.page).toBe(2)
  })

  it('reads a search again when a reload lands while its first read is in flight', async () => {
    const firstSearchRead = holdRead()
    let searchReads = 0
    vi.spyOn(teamAccessApi, 'getTeam').mockImplementation((_company, options) => {
      if (options?.memberQuery?.active.search !== 'kara') return Promise.resolve(okTeam(false))
      searchReads += 1
      // The first search read began before the change the reload is for.
      return searchReads === 1 ? firstSearchRead.promise : Promise.resolve(okTeam(true))
    })
    const { result, rerender } = renderPagedDirectory({ search: '', activePage: 1 })
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))
    rerender({ search: 'kara', activePage: 1 })
    await waitFor(() => expect(searchReads).toBe(1))

    let generation = 0
    act(() => {
      generation = result.current.reload()
    })
    await waitFor(() => expect(searchReads).toBe(2))
    firstSearchRead.resolve(okTeam(false))

    await waitFor(() => expect(result.current.acceptedReadGeneration).toBe(generation))
    expect(result.current.directory).toMatchObject({ snapshot: { signInTrackingEnabled: true } })
  })

  it('accepts a reload once a page change during it has read the new page', async () => {
    const reloadRead = holdRead()
    const secondPageRead = holdRead()
    let firstPageReads = 0
    vi.spyOn(teamAccessApi, 'getTeam').mockImplementation((_company, options) => {
      if (options?.memberQuery?.active.page === 2) return secondPageRead.promise
      firstPageReads += 1
      return firstPageReads === 1 ? Promise.resolve(okTeam(false)) : reloadRead.promise
    })
    const { result, rerender } = renderPagedDirectory({ search: '', activePage: 1 })
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))

    let generation = 0
    act(() => {
      generation = result.current.reload()
    })
    await waitFor(() => expect(firstPageReads).toBe(2))
    rerender({ search: '', activePage: 2 })
    reloadRead.resolve(okTeam(false))
    // The reload's own read has settled while the new page is still loading.
    await act(async () => {
      await new Promise((settle) => setTimeout(settle, 20))
    })
    expect(result.current.acceptedReadGeneration).toBeLessThan(generation)
    secondPageRead.resolve(okTeam(true))

    await waitFor(() => expect(result.current.acceptedReadGeneration).toBe(generation))
  })

  it('accepts a reload once the page shown after two page changes has read', async () => {
    const reloadRead = holdRead()
    const secondPageRead = holdRead()
    const thirdPageRead = holdRead()
    let firstPageReads = 0
    vi.spyOn(teamAccessApi, 'getTeam').mockImplementation((_company, options) => {
      const page = options?.memberQuery?.active.page
      if (page === 2) return secondPageRead.promise
      if (page === 3) return thirdPageRead.promise
      firstPageReads += 1
      return firstPageReads === 1 ? Promise.resolve(okTeam(false)) : reloadRead.promise
    })
    const { result, rerender } = renderPagedDirectory({ search: '', activePage: 1 })
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))

    let generation = 0
    act(() => {
      generation = result.current.reload()
    })
    await waitFor(() => expect(firstPageReads).toBe(2))
    rerender({ search: '', activePage: 2 })
    reloadRead.resolve(okTeam(false))
    // The reload now waits on page 2, which the next page change leaves unread.
    await act(async () => {
      await new Promise((settle) => setTimeout(settle, 20))
    })
    rerender({ search: '', activePage: 3 })
    await act(async () => {
      await new Promise((settle) => setTimeout(settle, 20))
    })
    thirdPageRead.resolve(okTeam(true))

    await waitFor(() => expect(result.current.acceptedReadGeneration).toBe(generation))
  })

  it('reads a page again when reconciliation cancelled its first read', async () => {
    const firstSecondPageRead = holdRead()
    let secondPageReads = 0
    vi.spyOn(teamAccessApi, 'getTeam').mockImplementation((_company, options) => {
      // Reconciliation reads outside the query, with no abort signal.
      if (!options?.signal) return Promise.resolve(okTeam(true))
      if (options.memberQuery?.active.page !== 2) return Promise.resolve(okTeam(false))
      secondPageReads += 1
      return secondPageReads === 1 ? firstSecondPageRead.promise : Promise.resolve(okTeam(true))
    })
    const { result, rerender } = renderPagedDirectory({ search: '', activePage: 1 })
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))
    rerender({ search: '', activePage: 2 })
    await waitFor(() => expect(secondPageReads).toBe(1))

    await act(async () => {
      await result.current.reconcileDirectory()
    })

    await waitFor(() => expect(result.current.pageSettled).toBe(true))
    expect(secondPageReads).toBe(2)
    expect(result.current.directory).toMatchObject({ snapshot: { signInTrackingEnabled: true } })
  })

  it('refuses a patch on one page while another page is reconciling', async () => {
    const reconcileRead = holdRead()
    vi.spyOn(teamAccessApi, 'getTeam').mockImplementation((_company, options) =>
      options?.signal ? Promise.resolve(okTeam(false)) : reconcileRead.promise
    )
    const { result, rerender, queryClient } = renderPagedDirectory({ search: '', activePage: 2 })
    await waitFor(() => expect(result.current.pageSettled).toBe(true))
    rerender({ search: '', activePage: 1 })
    await waitFor(() => expect(result.current.pageSettled).toBe(true))

    let reconciliation: Promise<TeamRead> | undefined
    act(() => {
      reconciliation = result.current.reconcileDirectory()
    })
    rerender({ search: '', activePage: 2 })
    await waitFor(() => expect(result.current.pageSettled).toBe(true))

    let patched = true
    act(() => {
      patched = result.current.applyTeamPatch((current) => ({ ...current, invites: [] }))
    })
    expect(patched).toBe(false)
    reconcileRead.resolve({
      kind: 'ok',
      status: 200,
      value: makeTeam({ resourceId: 'r-bruce', revision: 'rev-9' }),
    })
    await act(async () => {
      await reconciliation
    })

    const scope = { userId: 'me', companyId: DEFAULT_COMPANY_ID, masqueradeGeneration: 0 }
    const firstPage = queryClient.getQueryData<TeamSnapshot>(
      teamQueryKey(scope, DEFAULT_COMPANY_ID)
    )
    expect(firstPage?.members[0]?.resourceLink?.revision).toBe('rev-9')
  })

  it('reads a page again when invitations reload during its first read', async () => {
    const firstSecondPageRead = holdRead()
    let secondPageReads = 0
    vi.spyOn(teamAccessApi, 'getTeam').mockImplementation((_company, options) => {
      if (options?.memberQuery?.active.page !== 2) return Promise.resolve(okTeam(false))
      secondPageReads += 1
      return secondPageReads === 1 ? firstSecondPageRead.promise : Promise.resolve(okTeam(true))
    })
    const { result, rerender } = renderPagedDirectory({ search: '', activePage: 1 })
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))
    rerender({ search: '', activePage: 2 })
    await waitFor(() => expect(secondPageReads).toBe(1))

    await act(async () => {
      await result.current.reloadInvites()
    })
    // The first read began before the invitation change, so its answer must not stand.
    firstSecondPageRead.resolve(okTeam(false))

    await waitFor(() => expect(result.current.pageSettled).toBe(true))
    expect(secondPageReads).toBe(2)
    expect(result.current.directory).toMatchObject({ snapshot: { signInTrackingEnabled: true } })
  })

  it('patches every cached page, so a page shown again carries the change', async () => {
    vi.spyOn(teamAccessApi, 'getTeam').mockResolvedValue(okTeam(false))
    const { result, rerender, queryClient } = renderPagedDirectory({ search: '', activePage: 1 })
    await waitFor(() => expect(result.current.directory.kind).toBe('ready'))
    rerender({ search: '', activePage: 2 })
    await waitFor(() => expect(result.current.pageSettled).toBe(true))

    act(() => {
      expect(
        result.current.applyTeamPatch((current) => ({ ...current, signInTrackingEnabled: true }))
      ).toBe(true)
    })

    const scope = { userId: 'me', companyId: DEFAULT_COMPANY_ID, masqueradeGeneration: 0 }
    const firstPage = queryClient.getQueryData<TeamSnapshot>(
      teamQueryKey(scope, DEFAULT_COMPANY_ID)
    )
    expect(firstPage?.signInTrackingEnabled).toBe(true)
  })
})
