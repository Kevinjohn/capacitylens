import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { m } from '@/i18n'
import { DEFAULT_COMPANY_ID, jsonResponse, resetStoreWithCompany } from '@/test/fixtures'
import { mockApi, renderSection } from '@/test/MembersSectionTestKit'
import type { ApiFetchMock } from '@/test/MembersSectionTestKit'
import { pageInvitationList } from '@/test/teamPageFields'

beforeEach(async () => {
  await resetStoreWithCompany(DEFAULT_COMPANY_ID)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/** `count` live Editor invitations to `invitee01@wayne.test` onwards, in the server's order. */
function makeInvitations(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    role: 'editor',
    preauthEmail: `invitee${String(index + 1).padStart(2, '0')}@wayne.test`,
    expiresAt: '2099-01-01T00:00:00.000Z',
    createdAt: '2026-01-01T00:00:00.000Z',
  }))
}

// A server holding `invitations` that pages and searches them and forgets a revoked one.
function makeInvitationServer(invitations: ReturnType<typeof makeInvitations>) {
  return mockApi([{ userId: 'me', role: 'owner', isSelf: true }], {
    'GET /invitations': (_url, request) =>
      jsonResponse(pageInvitationList(invitations, request.url.searchParams)),
    // An empty suffix answers every revocation.
    'DELETE ': (_url, request) => {
      const id = Number(request.url.pathname.split('/').at(-1))
      invitations.splice(
        invitations.findIndex((invitation) => invitation.id === id),
        1
      )
      return new Response(null, { status: 204 })
    },
  })
}

const invitationReads = (fetchMock: ApiFetchMock) =>
  fetchMock.requests
    .filter((request) => request.method === 'GET' && request.url.pathname.endsWith('/invitations'))
    .map((request) => request.url.searchParams)

const outstanding = () => screen.getByTestId('outstanding-invites')
const rows = () => within(outstanding()).getAllByTestId('invite-row')
const invitePages = () => screen.getByRole('navigation', { name: m.settings_invites_pages() })
const searchField = () => screen.getByRole('searchbox', { name: m.settings_invites_search_label() })

describe('MembersSection outstanding invite pages', () => {
  it('hides the list while there are no invitations', async () => {
    vi.stubGlobal('fetch', makeInvitationServer([]))
    renderSection()

    await screen.findByTestId('members-section')
    await waitFor(() => expect(screen.getByTestId('invites-section')).toBeInTheDocument())
    expect(screen.queryByTestId('outstanding-invites')).not.toBeInTheDocument()
  })

  it('pages invitations 25 at a time and asks the server for each page', async () => {
    const user = userEvent.setup()
    const fetchMock = makeInvitationServer(makeInvitations(28))
    vi.stubGlobal('fetch', fetchMock)
    renderSection()

    await screen.findByText('invitee25@wayne.test')
    expect(rows()).toHaveLength(25)
    expect(
      within(outstanding()).getByText(m.pagination_showing_range({ first: 1, last: 25, total: 28 }))
    ).toBeInTheDocument()

    await user.click(within(invitePages()).getByRole('button', { name: /Next/ }))

    await screen.findByText('invitee28@wayne.test')
    await waitFor(() => expect(rows()).toHaveLength(3))
    expect(invitationReads(fetchMock).at(-1)?.get('page')).toBe('2')
  })

  it('searches on the server after a pause and starts again from the first page', async () => {
    const user = userEvent.setup()
    const fetchMock = makeInvitationServer(makeInvitations(28))
    vi.stubGlobal('fetch', fetchMock)
    renderSection()
    await screen.findByText('invitee25@wayne.test')
    await user.click(within(invitePages()).getByRole('button', { name: /Next/ }))
    await screen.findByText('invitee28@wayne.test')

    await user.type(searchField(), 'INVITEE07')

    await screen.findByText('invitee07@wayne.test')
    await waitFor(() => expect(rows()).toHaveLength(1))
    const lastRead = invitationReads(fetchMock).at(-1)
    expect(lastRead?.get('search')).toBe('INVITEE07')
    expect(lastRead?.get('page')).toBe('1')
    expect(invitationReads(fetchMock).filter((query) => query.has('search'))).toHaveLength(1)
  })

  it('says a search matched nothing and Clear search returns to the list and its field', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', makeInvitationServer(makeInvitations(3)))
    renderSection()
    await screen.findByText('invitee03@wayne.test')

    await user.type(searchField(), 'selina')

    const noMatches = await within(outstanding()).findByTestId('list-search-no-matches')
    expect(noMatches).toHaveTextContent(m.settings_invites_no_matches({ query: 'selina' }))
    expect(within(outstanding()).queryByRole('table')).not.toBeInTheDocument()

    await user.click(within(noMatches).getByRole('button', { name: m.list_search_clear() }))

    await screen.findByText('invitee03@wayne.test')
    expect(searchField()).toHaveValue('')
    expect(searchField()).toHaveFocus()
  })

  it('reads the list again after a revoke and follows the page the server answers', async () => {
    const user = userEvent.setup()
    const fetchMock = makeInvitationServer(makeInvitations(26))
    vi.stubGlobal('fetch', fetchMock)
    renderSection()
    await screen.findByText('invitee25@wayne.test')
    await user.click(within(invitePages()).getByRole('button', { name: /Next/ }))
    await screen.findByText('invitee26@wayne.test')

    await user.click(within(outstanding()).getByTestId('invite-revoke'))

    // Page 2 is past the end once its only invitation is gone, so the server answers page 1.
    await screen.findByText('invitee25@wayne.test')
    expect(screen.queryByText('invitee26@wayne.test')).not.toBeInTheDocument()
    await waitFor(() =>
      expect(
        screen.queryByRole('navigation', { name: m.settings_invites_pages() })
      ).not.toBeInTheDocument()
    )
  })
})
