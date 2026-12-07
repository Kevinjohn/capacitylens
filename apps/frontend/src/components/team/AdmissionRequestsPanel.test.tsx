import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { renderWithQueryClient as render } from '@/test/renderWithQueryClient'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { AdmissionRequest, TeamSnapshot } from '@/account/teamAccessApi'
import { QueryClient } from '@tanstack/react-query'
import { AdmissionRequestsPanel } from './AdmissionRequestsPanel'
import { teamQueryKey } from './useTeamDirectory'
import { makeTeamPageFields } from '@/test/teamPageFields'

const pendingRequest: AdmissionRequest = {
  userId: 'u1',
  email: 'diana.prince@example.com',
  requestedAt: null,
  invitedRole: 'viewer',
  approval: 'pending',
}

function teamPayload(admissionRequests: AdmissionRequest[]): TeamSnapshot {
  return {
    members: [],
    ...makeTeamPageFields([]),
    signInTrackingEnabled: false,
    resourceCandidates: [],
    invites: [],
    admissionRequests,
  }
}

afterEach(() => vi.restoreAllMocks())

describe('AdmissionRequestsPanel read and refusal states', () => {
  it('shows loading until the read finishes, then allows a failed read to be retried', async () => {
    type TeamResult = Awaited<ReturnType<typeof teamAccessApi.getTeam>>
    let finishRead!: (value: TeamResult) => void
    const firstRead = new Promise<TeamResult>((resolve) => {
      finishRead = resolve
    })
    let finishRetry!: (value: TeamResult) => void
    const retryRead = new Promise<TeamResult>((resolve) => {
      finishRetry = resolve
    })
    const list = vi
      .spyOn(teamAccessApi, 'getTeam')
      .mockReturnValueOnce(firstRead)
      .mockReturnValueOnce(retryRead)

    render(<AdmissionRequestsPanel companyId="acme" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading')
    expect(screen.getByTestId('admission-requests')).toHaveAttribute('aria-busy', 'true')

    finishRead({ kind: 'rejected', status: 503, message: 'Unavailable' })
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByTestId('admission-requests')).toHaveAttribute('aria-busy', 'true')

    finishRetry({ kind: 'ok', status: 200, value: teamPayload([pendingRequest]) })
    expect(await screen.findByTestId('admission-request')).toHaveTextContent(pendingRequest.email)
    expect(list).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('admission-requests')).toHaveAttribute('aria-busy', 'false')
  })

  it('shows loading while retrying a refresh that failed after a listing', async () => {
    type TeamResult = Awaited<ReturnType<typeof teamAccessApi.getTeam>>
    let finishRetry!: (value: TeamResult) => void
    const retryRead = new Promise<TeamResult>((resolve) => {
      finishRetry = resolve
    })
    vi.spyOn(teamAccessApi, 'getTeam')
      .mockResolvedValueOnce({ kind: 'ok', status: 200, value: teamPayload([pendingRequest]) })
      .mockResolvedValueOnce({ kind: 'rejected', status: 503, message: 'Unavailable' })
      .mockReturnValueOnce(retryRead)
    vi.spyOn(teamAccessApi, 'decideAdmission').mockResolvedValue({
      kind: 'ok',
      status: 204,
      value: true,
    })

    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.click(screen.getByTestId('admission-approve'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Loading')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByTestId('admission-requests')).toHaveAttribute('aria-busy', 'true')

    finishRetry({ kind: 'ok', status: 200, value: teamPayload([]) })
    expect(await screen.findByText('Nobody is waiting for approval.')).toBeInTheDocument()
  })

  it('explains approval only while at least one request is listed', async () => {
    const list = vi
      .spyOn(teamAccessApi, 'getTeam')
      .mockResolvedValueOnce({ kind: 'ok', status: 200, value: teamPayload([]) })
      .mockResolvedValueOnce({ kind: 'ok', status: 200, value: teamPayload([pendingRequest]) })

    const first = render(<AdmissionRequestsPanel companyId="acme" />)
    expect(await screen.findByText('Nobody is waiting for approval.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument()
    expect(screen.queryByText(/People who signed in and asked for access/)).not.toBeInTheDocument()
    first.unmount()

    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    expect(screen.getByText(/People who signed in and asked for access/)).toBeInTheDocument()
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('shows a decision refusal and keeps the request available', async () => {
    const list = vi
      .spyOn(teamAccessApi, 'getTeam')
      .mockResolvedValue({ kind: 'ok', status: 200, value: teamPayload([pendingRequest]) })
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
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('does not refresh after a pending decision settles after unmount', async () => {
    let finishDecision!: (value: Awaited<ReturnType<typeof teamAccessApi.decideAdmission>>) => void
    const decision = new Promise<Awaited<ReturnType<typeof teamAccessApi.decideAdmission>>>(
      (resolve) => {
        finishDecision = resolve
      }
    )
    const list = vi
      .spyOn(teamAccessApi, 'getTeam')
      .mockResolvedValue({ kind: 'ok', status: 200, value: teamPayload([pendingRequest]) })
    vi.spyOn(teamAccessApi, 'decideAdmission').mockReturnValueOnce(decision)

    const view = render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.click(screen.getByTestId('admission-approve'))
    view.unmount()

    await act(async () => {
      finishDecision({ kind: 'rejected', status: 403, message: 'Approval is unavailable.' })
    })

    expect(list).toHaveBeenCalledTimes(1)
  })

  it('aborts an in-flight team refresh on unmount without issuing a second request', async () => {
    let resolveRefresh!: (response: Response) => void
    let markRefreshStarted!: () => void
    const refreshStarted = new Promise<void>((resolve) => {
      markRefreshStarted = resolve
    })
    const refreshResponse = new Promise<Response>((resolve) => {
      resolveRefresh = resolve
    })
    // Team reads only; each read also lists both member pages, answered empty.
    const calls: { path: string; signal: AbortSignal | null }[] = []
    const listReads: AbortSignal[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), 'http://api.test')
      const method = (
        init?.method ?? (input instanceof Request ? input.method : 'GET')
      ).toUpperCase()
      if (method === 'POST') return new Response(null, { status: 204 })
      if (url.pathname.endsWith('/members')) {
        listReads.push(init?.signal as AbortSignal)
        return Response.json({
          data: [],
          metadata: { currentPage: 1, perPage: 25, total: 0, lastPage: 1 },
        })
      }

      calls.push({ path: url.pathname, signal: init?.signal as AbortSignal | null })
      if (calls.length === 2) {
        markRefreshStarted()
        return refreshResponse
      }
      return Response.json({
        data: teamPayload([pendingRequest]),
      })
    })

    const view = render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.click(screen.getByTestId('admission-approve'))
    await refreshStarted
    const refreshSignal = calls.at(-1)?.signal
    expect(refreshSignal).toBeTruthy()

    view.unmount()
    expect(refreshSignal?.aborted).toBe(true)

    await act(async () => {
      resolveRefresh(Response.json({ data: teamPayload([]) }))
      await refreshResponse
    })

    expect(calls.every((call) => call.path === '/api/v1/companies/acme/team')).toBe(true)
    expect(calls).toHaveLength(2)
    expect(listReads).toHaveLength(4)
    expect(listReads.slice(2).every((signal) => signal.aborted)).toBe(true)
  })
})

describe('AdmissionRequestsPanel shared team refresh', () => {
  const teamKey = teamQueryKey({ userId: null, companyId: null, masqueradeGeneration: 0 }, 'acme')
  const refreshedTeam = (invalidate: { mock: { calls: unknown[][] } }) =>
    invalidate.mock.calls.some(
      ([filters]) =>
        JSON.stringify((filters as { queryKey?: unknown }).queryKey) === JSON.stringify(teamKey)
    )

  it('invalidates the shared team query after an approve decision', async () => {
    const invalidate = vi.spyOn(QueryClient.prototype, 'invalidateQueries')
    vi.spyOn(teamAccessApi, 'getTeam').mockResolvedValue({
      kind: 'ok',
      status: 200,
      value: teamPayload([pendingRequest]),
    })
    vi.spyOn(teamAccessApi, 'decideAdmission').mockResolvedValue({
      kind: 'ok',
      status: 204,
      value: true,
    })
    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.click(screen.getByTestId('admission-approve'))
    await waitFor(() => expect(teamAccessApi.decideAdmission).toHaveBeenCalledOnce())
    await waitFor(() => expect(invalidate).toHaveBeenCalled())
    expect(refreshedTeam(invalidate)).toBe(true)
  })

  it('updates the cached admission request in place after a reject decision without re-reading the team', async () => {
    const invalidate = vi.spyOn(QueryClient.prototype, 'invalidateQueries')
    const getTeam = vi.spyOn(teamAccessApi, 'getTeam').mockResolvedValue({
      kind: 'ok',
      status: 200,
      value: teamPayload([pendingRequest]),
    })
    vi.spyOn(teamAccessApi, 'decideAdmission').mockResolvedValue({
      kind: 'ok',
      status: 204,
      value: true,
    })
    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findByTestId('admission-request')
    fireEvent.click(screen.getByTestId('admission-reject'))
    await waitFor(() => expect(teamAccessApi.decideAdmission).toHaveBeenCalledOnce())
    expect(await screen.findByTestId('admission-decided')).toHaveTextContent('Declined')
    expect(screen.queryByTestId('admission-reject')).not.toBeInTheDocument()
    expect(invalidate).not.toHaveBeenCalled()
    expect(getTeam).toHaveBeenCalledTimes(1)
  })

  it('places a declined request where the next team read lists it', async () => {
    const requested = (
      userId: string,
      email: string,
      requestedAt: string,
      approval: AdmissionRequest['approval']
    ): AdmissionRequest => ({
      userId,
      email,
      requestedAt,
      invitedRole: null,
      approval,
    })
    vi.spyOn(teamAccessApi, 'getTeam').mockResolvedValue({
      kind: 'ok',
      status: 200,
      value: teamPayload([
        requested('u1', 'barbara.gordon@example.com', '2026-12-01T03:00:00.000Z', 'pending'),
        requested('u2', 'kara.danvers@example.com', '2026-12-01T01:00:00.000Z', 'rejected'),
        requested('u3', 'jean.grey@example.com', '2026-12-01T00:00:00.000Z', 'revoked'),
      ]),
    })
    vi.spyOn(teamAccessApi, 'decideAdmission').mockResolvedValue({
      kind: 'ok',
      status: 204,
      value: true,
    })
    render(<AdmissionRequestsPanel companyId="acme" />)
    await screen.findAllByTestId('admission-request')
    fireEvent.click(screen.getByTestId('admission-reject'))
    await waitFor(() => expect(screen.queryByTestId('admission-reject')).not.toBeInTheDocument())
    const order = screen
      .getAllByTestId('admission-request')
      .map((row) => row.textContent.match(/[\w.]+@example\.com/)?.[0])
    expect(order).toEqual([
      'kara.danvers@example.com',
      'barbara.gordon@example.com',
      'jean.grey@example.com',
    ])
  })
})
