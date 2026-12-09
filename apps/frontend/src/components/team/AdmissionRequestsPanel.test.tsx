import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { QueryClient } from '@tanstack/react-query'
import type { AdmissionQueueStatus } from '@capacitylens/shared/account/types'
import { m } from '@/i18n'
import { renderWithQueryClient as render } from '@/test/renderWithQueryClient'
import { createDeferred } from '@/test/createDeferred'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { AdmissionListQuery, AdmissionRequest } from '@/account/teamAccessApi'
import { AdmissionRequestsPanel } from './AdmissionRequestsPanel'
import { admissionListsQueryKey, memberListsQueryKey, teamQueryKey } from './useTeamDirectory'

type ListResult = Awaited<ReturnType<typeof teamAccessApi.listAdmissionRequests>>
type DecisionResult = Awaited<ReturnType<typeof teamAccessApi.decideAdmission>>

const request = (
  userId: string,
  email: string,
  approval: AdmissionQueueStatus = 'pending'
): AdmissionRequest => ({ userId, email, requestedAt: null, invitedRole: 'viewer', approval })

const pendingRequest = request('u1', 'diana.prince@example.com')

const page = (requests: AdmissionRequest[], nextCursor: string | null = null): ListResult => ({
  kind: 'ok',
  status: 200,
  value: { requests, nextCursor },
})

const decided: DecisionResult = { kind: 'ok', status: 204, value: true }

/** `count` pending requests, numbered from 01, in the order the server lists them. */
const pendingRows = (count: number, name = 'kara') =>
  Array.from({ length: count }, (_, index) => {
    const label = String(index + 1).padStart(2, '0')
    return request(`${name}-${label}`, `${name}${label}@catco.example`)
  })

/**
 * Serves `queue` as the admission request list does: one status, an email search without case and
 * 25 a page, the cursor being the offset of the next page. The queue is read on every request, so
 * a test can move requests between statuses as a decision would.
 */
function serveQueue(queue: Partial<Record<AdmissionQueueStatus, AdmissionRequest[]>>) {
  return vi
    .spyOn(teamAccessApi, 'listAdmissionRequests')
    .mockImplementation(async ({ status, search, cursor }: AdmissionListQuery) => {
      const rows = (queue[status] ?? []).filter(
        (row) => !search || row.email.toLowerCase().includes(search.toLowerCase())
      )
      const start = Number(cursor ?? 0)
      const next = start + 25 < rows.length ? String(start + 25) : null
      return page(
        rows.slice(start, start + 25).map((row) => ({ ...row, approval: status })),
        next
      )
    })
}

const readsOf = (list: ReturnType<typeof serveQueue>, status: AdmissionQueueStatus) =>
  list.mock.calls.filter(([query]) => query.status === status).map(([query]) => query)

const listOf = (status: AdmissionQueueStatus) => screen.getByTestId(`admission-list-${status}`)

afterEach(() => vi.restoreAllMocks())

describe('AdmissionRequestsPanel read and refusal states', () => {
  it('shows loading until every list is read, then allows a failed read to be retried', async () => {
    const firstRead = createDeferred<ListResult>()
    const retryRead = createDeferred<ListResult>()
    const reads = [firstRead, retryRead]
    const list = vi
      .spyOn(teamAccessApi, 'listAdmissionRequests')
      .mockImplementation(async ({ status }) =>
        status === 'pending' ? (reads.shift() ?? retryRead).promise : page([])
      )

    render(<AdmissionRequestsPanel companyId="acme" />)
    expect(screen.getByText(m.settings_admission_loading())).toBeInTheDocument()
    expect(screen.getByTestId('admission-requests')).toHaveAttribute('aria-busy', 'true')

    firstRead.resolve({ kind: 'rejected', status: 503, message: 'Unavailable' })
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText(m.settings_admission_loading())).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByTestId('admission-requests')).toHaveAttribute('aria-busy', 'true')

    retryRead.resolve(page([pendingRequest]))
    expect(await screen.findByTestId('admission-request')).toHaveTextContent(pendingRequest.email)
    expect(readsOf(list, 'pending')).toHaveLength(2)
    // Only the failed list is read again.
    expect(readsOf(list, 'rejected')).toHaveLength(1)
    expect(screen.getByTestId('admission-requests')).toHaveAttribute('aria-busy', 'false')
  })

  it('explains approval only while at least one request is listed', async () => {
    const queue: Partial<Record<AdmissionQueueStatus, AdmissionRequest[]>> = {}
    serveQueue(queue)

    const first = render(<AdmissionRequestsPanel companyId="acme" />)
    expect(await screen.findByText('Nobody is waiting for approval.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument()
    expect(screen.queryByText(/People who signed in and asked for access/)).not.toBeInTheDocument()
    expect(
      screen.queryByRole('searchbox', { name: m.settings_admission_search_label() })
    ).not.toBeInTheDocument()
    first.unmount()

    queue.pending = [pendingRequest]
    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    expect(screen.getByText(/People who signed in and asked for access/)).toBeInTheDocument()
    expect(
      screen.getByRole('searchbox', { name: m.settings_admission_search_label() })
    ).toBeInTheDocument()
  })

  it('lists each status under its own heading; only a pending request can be declined', async () => {
    serveQueue({
      pending: [pendingRequest],
      rejected: [request('u2', 'kara.danvers@example.com')],
      revoked: [request('u3', 'jean.grey@example.com')],
    })

    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findAllByTestId('admission-request')

    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(headings).toEqual([
      m.settings_admission_pending_heading(),
      m.settings_admission_declined(),
      m.settings_admission_revoked(),
    ])
    expect(within(listOf('pending')).getByTestId('admission-reject')).toBeInTheDocument()
    for (const status of ['rejected', 'revoked'] as const) {
      expect(within(listOf(status)).getByTestId('admission-approve')).toBeInTheDocument()
      expect(within(listOf(status)).queryByTestId('admission-reject')).not.toBeInTheDocument()
    }
    // Every list fits on one page, so none shows page controls.
    expect(screen.queryByTestId('list-pagination')).not.toBeInTheDocument()
  })

  it('shows a decision refusal, reads the lists again and keeps the request available', async () => {
    const list = serveQueue({ pending: [pendingRequest] })
    const decide = vi
      .spyOn(teamAccessApi, 'decideAdmission')
      .mockResolvedValue({ kind: 'rejected', status: 403, message: 'Approval is unavailable.' })

    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.click(screen.getByTestId('admission-approve'))

    expect(await screen.findByRole('alert')).toHaveTextContent('Approval is unavailable.')
    expect(screen.getByTestId('admission-request')).toHaveTextContent(pendingRequest.email)
    await waitFor(() => expect(screen.getByTestId('admission-approve')).toBeEnabled())
    expect(decide).toHaveBeenCalledWith(expect.any(Function), 'u1', 'approve')
    expect(readsOf(list, 'pending')).toHaveLength(2)
  })

  it('does not refresh after a pending decision settles after unmount', async () => {
    const decision = createDeferred<DecisionResult>()
    const list = serveQueue({ pending: [pendingRequest] })
    vi.spyOn(teamAccessApi, 'decideAdmission').mockReturnValueOnce(decision.promise)

    const view = render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.click(screen.getByTestId('admission-approve'))
    view.unmount()

    await act(async () => {
      decision.resolve({ kind: 'rejected', status: 403, message: 'Approval is unavailable.' })
    })

    expect(list).toHaveBeenCalledTimes(3)
  })

  it('aborts in-flight list refreshes on unmount without issuing a second request', async () => {
    const refreshResponse = createDeferred<Response>()
    const calls: { path: string; signal: AbortSignal | null }[] = []
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), 'http://api.test')
      const method = (
        init?.method ?? (input instanceof Request ? input.method : 'GET')
      ).toUpperCase()
      if (method === 'POST') return new Response(null, { status: 204 })

      calls.push({ path: url.pathname, signal: init?.signal as AbortSignal | null })
      if (calls.length > 3) return refreshResponse.promise
      const pending = url.searchParams.get('status') === 'pending'
      return Response.json({
        data: pending ? [{ userId: 'u1', email: pendingRequest.email, requestedAt: null }] : [],
        metadata: { nextCursor: null },
      })
    })

    const view = render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.click(screen.getByTestId('admission-approve'))
    await waitFor(() => expect(calls).toHaveLength(6))
    const refreshSignals = calls.slice(3).map((call) => call.signal)

    view.unmount()
    for (const signal of refreshSignals) expect(signal?.aborted).toBe(true)

    await act(async () => {
      refreshResponse.resolve(Response.json({ data: [], metadata: { nextCursor: null } }))
      await refreshResponse.promise
    })

    expect(calls.every((call) => call.path === '/api/v1/admission/requests')).toBe(true)
    expect(fetch).toHaveBeenCalledTimes(7)
  })
})

describe('AdmissionRequestsPanel pages and search', () => {
  it('pages one list with Previous and Next, leaving the others on their first page', async () => {
    const list = serveQueue({
      pending: pendingRows(27),
      rejected: [request('u2', 'jean.grey@example.com')],
    })

    render(<AdmissionRequestsPanel companyId="acme" />)
    await within(await screen.findByTestId('admission-list-pending')).findByText(
      'kara25@catco.example'
    )
    const pages = screen.getByRole('navigation', { name: m.settings_admission_pages_pending() })
    expect(screen.getByText(m.pagination_showing_count({ count: 25 }))).toBeInTheDocument()
    expect(within(pages).getByRole('button', { name: /Previous/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    )

    fireEvent.click(within(pages).getByRole('button', { name: /Next/ }))
    expect(await within(listOf('pending')).findByText('kara27@catco.example')).toBeInTheDocument()
    expect(within(listOf('pending')).getAllByTestId('admission-request')).toHaveLength(2)
    expect(screen.getByText(m.pagination_showing_count({ count: 2 }))).toBeInTheDocument()
    expect(readsOf(list, 'pending').at(-1)).toEqual({ status: 'pending', cursor: '25' })
    expect(within(listOf('rejected')).getByText('jean.grey@example.com')).toBeInTheDocument()
    expect(readsOf(list, 'rejected')).toHaveLength(1)

    fireEvent.click(
      within(
        screen.getByRole('navigation', { name: m.settings_admission_pages_pending() })
      ).getByRole('button', { name: /Previous/ })
    )
    expect(await within(listOf('pending')).findByText('kara01@catco.example')).toBeInTheDocument()
    expect(within(listOf('pending')).getAllByTestId('admission-request')).toHaveLength(25)
  })

  it('searches every list from its first page, and offers Clear search when nothing matches', async () => {
    const list = serveQueue({
      pending: [...pendingRows(26), request('u1', 'diana.prince@example.com')],
      rejected: [request('u2', 'kara.danvers@example.com')],
      revoked: [request('u3', 'jean.grey@example.com')],
    })

    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findAllByTestId('admission-request')
    fireEvent.click(
      within(
        screen.getByRole('navigation', { name: m.settings_admission_pages_pending() })
      ).getByRole('button', { name: /Next/ })
    )
    await within(listOf('pending')).findByText('diana.prince@example.com')

    const search = screen.getByRole('searchbox', { name: m.settings_admission_search_label() })
    fireEvent.change(search, { target: { value: 'KARA' } })
    await waitFor(() =>
      expect(within(listOf('rejected')).queryByText('kara.danvers@example.com')).toBeInTheDocument()
    )
    await waitFor(() => expect(screen.queryByTestId('admission-list-revoked')).toBeNull())
    for (const status of ['pending', 'rejected', 'revoked'] as const) {
      expect(readsOf(list, status).at(-1)).toEqual({ status, search: 'KARA' })
    }
    expect(within(listOf('pending')).getByText('kara01@catco.example')).toBeInTheDocument()

    fireEvent.change(search, { target: { value: 'bruce' } })
    const noMatches = await screen.findByTestId('list-search-no-matches')
    expect(noMatches).toHaveTextContent(m.settings_admission_no_matches({ query: 'bruce' }))
    expect(screen.queryByText('Nobody is waiting for approval.')).not.toBeInTheDocument()

    fireEvent.click(within(noMatches).getByRole('button', { name: m.list_search_clear() }))
    expect(await screen.findByText('jean.grey@example.com')).toBeInTheDocument()
    expect(search).toHaveFocus()
    expect(search).toHaveValue('')
    // Clearing returns to the unsearched queue on its first page, not the page shown before.
    expect(await within(listOf('pending')).findByText('kara01@catco.example')).toBeInTheDocument()
    expect(within(listOf('pending')).queryByText('diana.prince@example.com')).toBeNull()
    expect(readsOf(list, 'pending').at(-1)).toEqual({ status: 'pending' })
  })

  it('steps back a page when the last request on it was decided', async () => {
    const queue = { pending: pendingRows(26), rejected: [] as AdmissionRequest[] }
    serveQueue(queue)
    vi.spyOn(teamAccessApi, 'decideAdmission').mockImplementation(async (_send, userId) => {
      queue.pending = queue.pending.filter((row) => row.userId !== userId)
      return decided
    })

    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findAllByTestId('admission-request')
    fireEvent.click(
      within(
        screen.getByRole('navigation', { name: m.settings_admission_pages_pending() })
      ).getByRole('button', { name: /Next/ })
    )
    await within(listOf('pending')).findByText('kara26@catco.example')

    fireEvent.click(screen.getByTestId('admission-approve'))

    await waitFor(() =>
      expect(within(listOf('pending')).getAllByTestId('admission-request')).toHaveLength(25)
    )
    expect(within(listOf('pending')).getByText('kara01@catco.example')).toBeInTheDocument()
    // The first page now holds every request, so no page controls remain.
    await waitFor(() => expect(screen.queryByTestId('list-pagination')).not.toBeInTheDocument())
  })
})

describe('AdmissionRequestsPanel decisions', () => {
  const scope = { userId: null, companyId: null, masqueradeGeneration: 0 }
  const keys = (invalidate: { mock: { calls: unknown[][] } }) =>
    invalidate.mock.calls.map(([filters]) =>
      JSON.stringify((filters as { queryKey?: unknown }).queryKey)
    )

  it('reads the admission lists, the team and the member lists again after an approval', async () => {
    const invalidate = vi.spyOn(QueryClient.prototype, 'invalidateQueries')
    serveQueue({ pending: [pendingRequest] })
    vi.spyOn(teamAccessApi, 'decideAdmission').mockResolvedValue(decided)

    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.click(screen.getByTestId('admission-approve'))

    await waitFor(() => expect(invalidate).toHaveBeenCalledTimes(3))
    expect(keys(invalidate)).toEqual([
      JSON.stringify(admissionListsQueryKey(scope)),
      JSON.stringify(teamQueryKey(scope, 'acme')),
      JSON.stringify(memberListsQueryKey(scope)),
    ])
  })

  it('moves a declined request to the declined list on the next read', async () => {
    const queue = { pending: [pendingRequest], rejected: [] as AdmissionRequest[] }
    serveQueue(queue)
    vi.spyOn(teamAccessApi, 'decideAdmission').mockImplementation(async () => {
      queue.rejected = queue.pending
      queue.pending = []
      return decided
    })

    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.click(screen.getByTestId('admission-reject'))

    expect(
      await within(await screen.findByTestId('admission-list-rejected')).findByText(
        pendingRequest.email
      )
    ).toBeInTheDocument()
    expect(screen.queryByTestId('admission-list-pending')).not.toBeInTheDocument()
    expect(screen.queryByTestId('admission-reject')).not.toBeInTheDocument()
  })
})
