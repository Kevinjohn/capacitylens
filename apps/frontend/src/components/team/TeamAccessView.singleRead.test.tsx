import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { m } from '@/i18n'
import { makeEditors, makePagedTeamServer, readMemberListQueries } from '@/test/pagedTeamServer'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AuthContext } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import { permissionValue } from '@/test/permissionGrants'
import { DEFAULT_COMPANY_ID, jsonResponse, resetStoreWithCompany } from '@/test/fixtures'
import { fakeApiFetch, makeAuthValue, makeRawMember } from '@/test/MembersSectionTestKit'
import { TeamAccessView } from './TeamAccessView'
import { pageInvitationList, withTeamPageFields } from '@/test/teamPageFields'

beforeEach(async () => {
  await resetStoreWithCompany(DEFAULT_COMPANY_ID)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('TeamAccessView reads', () => {
  it('loads independent lists once and switches between them without losing search state', async () => {
    const user = userEvent.setup()
    const fetchMock = fakeApiFetch((path, request) => {
      if (request.method === 'DELETE' && request.url.pathname.endsWith('/invitations/1')) {
        return jsonResponse(
          { errors: [{ code: 'E_FORBIDDEN', message: 'Revocation refused.' }] },
          403
        )
      }
      if (request.method === 'GET' && request.url.pathname.endsWith('/invitations')) {
        return jsonResponse(
          pageInvitationList(
            [
              {
                id: 1,
                role: 'editor',
                preauthEmail: 'tim@wayne.test',
                expiresAt: '2099-01-01T00:00:00.000Z',
                createdAt: '2026-01-01T00:00:00.000Z',
              },
            ],
            request.url.searchParams
          )
        )
      }
      if (request.method === 'GET' && path === `/api/v1/companies/${DEFAULT_COMPANY_ID}/team`) {
        return jsonResponse({
          data: withTeamPageFields({
            signInTrackingEnabled: false,
            members: [
              makeRawMember({ userId: 'me', role: 'owner', name: 'Bruce Wayne', isSelf: true }),
              makeRawMember({ userId: 'selina', role: 'admin', name: 'Selina Kyle' }),
            ],
            resourceCandidates: [],
          }),
        })
      }
      if (request.method === 'GET' && request.url.pathname === '/api/v1/admission/requests') {
        const pending = request.url.searchParams.get('status') === 'pending'
        return jsonResponse({
          data: pending
            ? [{ userId: 'stephanie', email: 'stephanie@wayne.test', requestedAt: null }]
            : [],
          metadata: { nextCursor: null },
        })
      }
      throw new Error(`Unexpected request: ${request.method} ${path}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={makeAuthValue()}>
          <PermissionContext.Provider value={permissionValue('owner', 'resolved')}>
            <MemoryRouter>
              <TeamAccessView />
            </MemoryRouter>
          </PermissionContext.Provider>
        </AuthContext.Provider>
      </QueryClientProvider>
    )

    expect(await screen.findByText('Selina Kyle')).toBeVisible()
    expect(await screen.findByText(/tim@wayne\.test/)).not.toBeVisible()
    expect(await screen.findByText('stephanie@wayne.test')).not.toBeVisible()
    expect(screen.getByTestId('invite-open')).toBeVisible()
    expect(screen.queryByTestId('ownership-transfer-card')).not.toBeInTheDocument()

    // One Team read every reader shares, and the first page of each member, invitation and
    // admission list.
    expect(fetchMock.requests.map((req) => `${req.method} ${req.path}`).sort()).toEqual([
      'GET /api/v1/admission/requests?status=pending',
      'GET /api/v1/admission/requests?status=rejected',
      'GET /api/v1/admission/requests?status=revoked',
      `GET /api/v1/companies/${DEFAULT_COMPANY_ID}/invitations?page=1`,
      `GET /api/v1/companies/${DEFAULT_COMPANY_ID}/members?status=active&page=1`,
      `GET /api/v1/companies/${DEFAULT_COMPANY_ID}/members?status=suspended&page=1`,
      `GET /api/v1/companies/${DEFAULT_COMPANY_ID}/team`,
    ])

    const selectPanel = async (label: string) =>
      user.click(screen.getByRole('tab', { name: label }))

    const openAndCloseInvite = async () => {
      await user.click(screen.getByRole('button', { name: m.settings_invite_open() }))
      const dialog = screen.getByRole('dialog', { name: m.settings_invite_heading() })
      expect(dialog).toBeVisible()
      await user.click(within(dialog).getByRole('button', { name: m.form_cancel() }))
      await waitFor(() => expect(dialog).not.toBeInTheDocument())
    }

    await openAndCloseInvite()
    await selectPanel(m.settings_invites_heading())
    expect(screen.getByText('Selina Kyle')).not.toBeVisible()
    expect(screen.getByText(/tim@wayne\.test/)).toBeVisible()
    const invitationSearch = screen.getByRole('searchbox', {
      name: m.settings_invites_search_label(),
    })
    await user.type(invitationSearch, 'tim')
    await waitFor(() =>
      expect(fetchMock.requests.at(-1)?.url.searchParams.get('search')).toBe('tim')
    )

    await selectPanel(m.settings_admission_heading())
    expect(invitationSearch).not.toBeVisible()
    expect(screen.getByText('stephanie@wayne.test')).toBeVisible()
    await selectPanel(m.ownership_transfer_submit())
    expect(screen.getByTestId('ownership-transfer-card')).toBeVisible()
    expect(screen.getByText('stephanie@wayne.test')).not.toBeVisible()

    await selectPanel(m.settings_members_heading())
    expect(screen.getByText('Selina Kyle')).toBeVisible()
    expect(screen.getByText('stephanie@wayne.test')).not.toBeVisible()
    await selectPanel(m.settings_invites_heading())
    expect(invitationSearch).toBeVisible()
    expect(invitationSearch).toHaveValue('tim')
    await openAndCloseInvite()

    await user.click(
      screen.getByRole('button', {
        name: m.settings_invite_revoke_aria({ email: 'tim@wayne.test' }),
      })
    )
    expect(await screen.findByText('Revocation refused.')).toBeVisible()
    await selectPanel(m.settings_members_heading())
    expect(screen.getByText('Revocation refused.')).toBeVisible()
  })

  it('reads only the active member list again when it pages', async () => {
    const user = userEvent.setup()
    const fetchMock = makePagedTeamServer([
      { userId: 'me', role: 'owner', name: 'Bruce Wayne', isSelf: true },
      ...makeEditors(28),
      // Served last, so this candidate is not on the first page the directory shows.
      { userId: 'zatanna', role: 'admin', name: 'Zatanna Zatara', ownershipCandidate: true },
    ])
    vi.stubGlobal('fetch', fetchMock)
    renderTeamAccessView()

    await screen.findByText('editor24@wayne.test')
    expect(screen.queryByText('Zatanna Zatara')).not.toBeInTheDocument()
    expect(readMemberListQueries(fetchMock, 'active')).toHaveLength(1)

    // Ownership candidates come from the server whatever member page the directory shows.
    await user.click(screen.getByRole('tab', { name: m.ownership_transfer_submit() }))
    await user.click(screen.getByTestId('ownership-transfer-open'))
    await user.click(
      await screen.findByRole('combobox', { name: m.ownership_transfer_nominee_label() })
    )
    expect(await screen.findByRole('option', { name: 'Zatanna Zatara' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: m.ownership_transfer_close() }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('tab', { name: m.settings_members_heading() }))
    const readsBeforePaging = readMemberListQueries(fetchMock, 'active').length
    const otherReads = () =>
      fetchMock.requests.filter((request) => !request.url.searchParams.has('status', 'active'))
        .length
    const otherReadsBeforePaging = otherReads()

    const pages = screen.getByRole('navigation', { name: m.settings_members_pages_active() })
    await user.click(within(pages).getByRole('button', { name: /Next/ }))

    await screen.findByText('editor28@wayne.test')
    const reads = readMemberListQueries(fetchMock, 'active')
    expect(reads).toHaveLength(readsBeforePaging + 1)
    expect(reads.at(-1)?.get('page')).toBe('2')
    expect(otherReads()).toBe(otherReadsBeforePaging)
  })
})

function renderTeamAccessView() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={makeAuthValue()}>
        <PermissionContext.Provider value={permissionValue('owner', 'resolved')}>
          <MemoryRouter>
            <TeamAccessView />
          </MemoryRouter>
        </PermissionContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  )
}
