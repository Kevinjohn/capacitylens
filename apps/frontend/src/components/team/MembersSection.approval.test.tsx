import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AuthContext } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import { permissionValue } from '@/test/permissionGrants'
import { DEFAULT_COMPANY_ID, jsonResponse, resetStoreWithCompany } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { m } from '@/i18n'
import { teamAccessApi } from '@/account/teamAccessApi'
import {
  chooseMemberAction,
  fakeApiFetch,
  makeAuthValue,
  makeRawMember,
  mockApi,
  openSuspendedMembers,
  renderSection,
  waitForMemberRow,
} from '@/test/MembersSectionTestKit'
import type { RawMember } from '@/test/MembersSectionTestKit'
import { MembersSection } from './MembersSection'
import { AdmissionRequestsPanel } from './AdmissionRequestsPanel'
import { withTeamPageFields } from '@/test/teamPageFields'

beforeEach(async () => {
  await resetStoreWithCompany()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const decisionPath = (userId: string) => `/api/v1/admission/requests/${userId}/decisions`

/**
 * A server for one Owner and `member`: an approval clears `needsApproval` and nothing else, and a
 * restore makes the membership active and leaves the approval alone, as the backend does.
 */
function statefulApi(member: RawMember) {
  let current = member
  return fakeApiFetch((path, request) => {
    if (request.method === 'GET' && path.endsWith('/team')) {
      return jsonResponse({
        data: withTeamPageFields({
          signInTrackingEnabled: false,
          members: [
            makeRawMember({ userId: 'me', role: 'owner', isSelf: true }),
            makeRawMember(current),
          ],
          resourceCandidates: [],
        }),
      })
    }
    if (request.method === 'GET' && request.url.pathname === '/api/v1/admission/requests') {
      // A member whose approval was withdrawn waits in the revoked list until approved again.
      const waiting = request.url.searchParams.get('status') === 'revoked' && current.needsApproval
      return jsonResponse({
        data: waiting
          ? [{ userId: current.userId, email: `${current.userId}@x.io`, requestedAt: null }]
          : [],
        metadata: { nextCursor: null },
      })
    }
    if (request.method === 'POST' && path === decisionPath(current.userId)) {
      current = { ...current, needsApproval: false }
      return jsonResponse({ data: { userId: current.userId, approval: { status: 'approved' } } })
    }
    if (request.method === 'PATCH' && path.endsWith(`/members/${current.userId}/status`)) {
      current = { ...current, status: 'active' }
    }
    return new Response(null, { status: 204 })
  })
}

/** Members with Waiting for approval beside it, sharing one query cache as Team & access does. */
function renderWithRequestsPanel() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={makeAuthValue()}>
        <PermissionContext.Provider value={permissionValue('owner')}>
          <MemoryRouter initialEntries={['/team']}>
            <AdmissionRequestsPanel companyId={DEFAULT_COMPANY_ID} />
            <MembersSection />
          </MemoryRouter>
        </PermissionContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  )
}

describe('MembersSection — a member whose approval was withdrawn', () => {
  it('shows the blocked badge and Approve access, and approving refreshes the row and the requests', async () => {
    const user = userEvent.setup()
    const fetchMock = statefulApi({
      userId: 'clark',
      role: 'editor',
      name: 'Clark Kent',
      needsApproval: true,
    })
    vi.stubGlobal('fetch', fetchMock)
    const getTeam = vi.spyOn(teamAccessApi, 'getTeam')
    renderWithRequestsPanel()

    const row = await waitForMemberRow(/clark@x\.io/)
    // Never shown as a plain active member.
    expect(within(row).getByTestId('member-status')).toHaveTextContent(
      m.settings_member_status_needs_approval()
    )
    await waitFor(() => expect(getTeam).toHaveBeenCalledTimes(1))
    expect(
      await within(await screen.findByTestId('admission-list-revoked')).findByText('clark@x.io')
    ).toBeInTheDocument()

    await user.click(within(row).getByRole('button', { name: /^Approve access for Clark Kent/ }))

    await waitFor(() =>
      expect(fetchMock.requests).toContainEqual(
        expect.objectContaining({
          path: decisionPath('clark'),
          method: 'POST',
          body: JSON.stringify({ decision: 'approve' }),
        })
      )
    )
    await waitFor(() =>
      expect(useStore.getState().notice?.message).toBe(m.settings_members_access_approved())
    )
    const refreshed = await waitForMemberRow(/clark@x\.io/)
    await waitFor(() =>
      expect(within(refreshed).queryByTestId('member-status')).not.toBeInTheDocument()
    )
    expect(within(refreshed).queryByTestId('member-approve-access')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId('admission-request')).not.toBeInTheDocument())
    expect(getTeam).toHaveBeenCalledTimes(2)
  })

  it('re-reads the shared team query when approving an active Admin so ownershipCandidate stays server-projected', async () => {
    const user = userEvent.setup()
    const fetchMock = statefulApi({
      userId: 'barbara',
      role: 'admin',
      name: 'Barbara Gordon',
      needsApproval: true,
    })
    vi.stubGlobal('fetch', fetchMock)
    const getTeam = vi.spyOn(teamAccessApi, 'getTeam')
    renderWithRequestsPanel()

    const row = await waitForMemberRow(/barbara@x\.io/)
    await waitFor(() => expect(getTeam).toHaveBeenCalledTimes(1))

    await user.click(
      within(row).getByRole('button', { name: /^Approve access for Barbara Gordon/ })
    )

    await waitFor(() => expect(getTeam).toHaveBeenCalledTimes(2))
    const refreshed = await waitForMemberRow(/barbara@x\.io/)
    await waitFor(() =>
      expect(within(refreshed).queryByTestId('member-status')).not.toBeInTheDocument()
    )
  })

  it('reports a refused approval the way Waiting for approval does', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      mockApi(
        [
          { userId: 'me', role: 'owner', isSelf: true },
          { userId: 'clark', role: 'editor', needsApproval: true },
        ],
        {
          [`POST ${decisionPath('clark')}`]: () =>
            jsonResponse({ errors: [{ code: 'E_FORBIDDEN', message: 'Forbidden.' }] }, 403),
        }
      )
    )
    renderSection()
    const row = await waitForMemberRow(/clark@x\.io/)
    await user.click(within(row).getByTestId('member-approve-access'))
    expect(await screen.findByText('Forbidden.')).toBeInTheDocument()
    expect(useStore.getState().notice?.message).not.toBe(m.settings_members_access_approved())
  })

  it('offers no Approve access on a row the reader cannot manage', async () => {
    vi.stubGlobal(
      'fetch',
      mockApi([
        { userId: 'me', role: 'owner', isSelf: true, needsApproval: false },
        { userId: 'clark', role: 'editor', needsApproval: true, manage: false },
      ])
    )
    renderSection()
    const row = await waitForMemberRow(/clark@x\.io/)
    expect(within(row).getByTestId('member-status')).toHaveTextContent(
      m.settings_member_status_needs_approval()
    )
    expect(within(row).queryByTestId('member-approve-access')).not.toBeInTheDocument()
  })

  it('keeps suspension and approval apart: both badges and actions, and Restore leaves the block', async () => {
    const user = userEvent.setup()
    const fetchMock = statefulApi({
      userId: 'diana',
      role: 'editor',
      name: 'Diana Prince',
      status: 'suspended',
      needsApproval: true,
    })
    vi.stubGlobal('fetch', fetchMock)
    renderSection()
    await openSuspendedMembers(user)
    const row = await waitForMemberRow(/diana@x\.io/)
    expect(
      within(row)
        .getAllByTestId('member-status')
        .map((badge) => badge.textContent)
    ).toEqual([m.settings_member_status_suspended(), m.settings_member_status_needs_approval()])
    expect(
      within(row).getByRole('button', { name: /^Approve access for Diana Prince/ })
    ).toBeInTheDocument()

    await chooseMemberAction(user, row, 'member-restore')
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: /restore/i })
    )
    await waitFor(() =>
      expect(fetchMock.requests).toContainEqual(
        expect.objectContaining({
          path: `/api/v1/companies/${DEFAULT_COMPANY_ID}/members/diana/status`,
          method: 'PATCH',
          body: JSON.stringify({ status: 'active' }),
        })
      )
    )
    const activeTable = await screen.findByTestId('members-table')
    const restored = await waitFor(() => {
      const found = within(activeTable)
        .getAllByTestId('member-row')
        .find((candidate) => within(candidate).queryByText(/diana@x\.io/))
      expect(found).toBeDefined()
      return found as HTMLElement
    })
    expect(
      within(restored)
        .getAllByTestId('member-status')
        .map((badge) => badge.textContent)
    ).toEqual([m.settings_member_status_needs_approval()])
    expect(within(restored).getByTestId('member-approve-access')).toBeInTheDocument()
    expect(fetchMock.requests.map((request) => request.path)).not.toContainEqual(
      decisionPath('diana')
    )
  })
})
