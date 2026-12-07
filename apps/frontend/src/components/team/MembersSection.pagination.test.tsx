import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { m } from '@/i18n'
import { DEFAULT_COMPANY_ID, resetStoreWithCompany } from '@/test/fixtures'
import { confirmMemberAction, renderSection, waitForMemberRow } from '@/test/MembersSectionTestKit'
import type { RawMember } from '@/test/MembersSectionTestKit'
import { makeEditors, makePagedTeamServer, readTeamQueries } from '@/test/pagedTeamServer'

const OWNER: RawMember = {
  userId: 'me',
  role: 'owner',
  name: 'Bruce Wayne',
  email: 'bruce@wayne.test',
  isSelf: true,
}

beforeEach(async () => {
  await resetStoreWithCompany(DEFAULT_COMPANY_ID)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// Rows from the previous page stay on screen while the next one loads, so retry until it shows.
const waitForMemberText = (email: RegExp) =>
  waitFor(() => expect(screen.getByText(email)).toBeInTheDocument())

const activePagination = () =>
  screen.getByRole('navigation', { name: m.settings_members_pages_active() })

describe('MembersSection member pages', () => {
  it('hides the page footer while every member fits on one page', async () => {
    vi.stubGlobal('fetch', makePagedTeamServer([OWNER, ...makeEditors(24)]))
    renderSection()

    await waitForMemberRow(/editor24@wayne\.test/)
    expect(screen.queryByTestId('list-pagination')).not.toBeInTheDocument()
  })

  it('pages active members 25 at a time with buttons and asks the server for each page', async () => {
    const user = userEvent.setup()
    const fetchMock = makePagedTeamServer([OWNER, ...makeEditors(29)])
    vi.stubGlobal('fetch', fetchMock)
    renderSection()

    await waitForMemberRow(/editor24@wayne\.test/)
    expect(
      screen.getByText(m.pagination_showing_range({ first: 1, last: 25, total: 30 }))
    ).toBeInTheDocument()
    const pages = activePagination()
    expect(within(pages).queryAllByRole('link')).toHaveLength(0)
    expect(
      within(pages).getByRole('button', { name: m.pagination_page({ page: 1 }) })
    ).toHaveAttribute('aria-current', 'page')
    expect(within(pages).getByRole('button', { name: /Previous/ })).toBeDisabled()

    await user.click(within(pages).getByRole('button', { name: /Next/ }))

    await waitForMemberText(/editor29@wayne\.test/)
    expect(screen.queryByText(/editor24@wayne\.test/)).not.toBeInTheDocument()
    expect(
      screen.getByText(m.pagination_showing_range({ first: 26, last: 30, total: 30 }))
    ).toBeInTheDocument()
    expect(within(activePagination()).getByRole('button', { name: /Next/ })).toBeDisabled()
    expect(readTeamQueries(fetchMock).at(-1)?.get('activePage')).toBe('2')
  })

  it('searches on the server after a pause and starts again from the first page', async () => {
    const user = userEvent.setup()
    const fetchMock = makePagedTeamServer([OWNER, ...makeEditors(29)])
    vi.stubGlobal('fetch', fetchMock)
    renderSection()
    await waitForMemberRow(/editor24@wayne\.test/)
    await user.click(within(activePagination()).getByRole('button', { name: /Next/ }))
    await waitForMemberText(/editor29@wayne\.test/)

    await user.type(
      screen.getByRole('searchbox', { name: m.settings_members_search_label() }),
      'EDITOR 07'
    )

    await waitForMemberText(/editor07@wayne\.test/)
    expect(screen.queryByText(/editor29@wayne\.test/)).not.toBeInTheDocument()
    const lastRead = readTeamQueries(fetchMock).at(-1)
    expect(lastRead?.get('search')).toBe('EDITOR 07')
    expect(lastRead?.has('activePage')).toBe(false)
    // The search is sent once, after typing pauses, rather than once per key.
    expect(readTeamQueries(fetchMock).filter((query) => query.has('search'))).toHaveLength(1)
    expect(screen.queryByTestId('list-pagination')).not.toBeInTheDocument()
  })

  it('keeps no matches apart from an empty directory and clears the search', async () => {
    const user = userEvent.setup()
    const fetchMock = makePagedTeamServer([OWNER, ...makeEditors(3)])
    vi.stubGlobal('fetch', fetchMock)
    renderSection()
    await waitForMemberRow(/editor03@wayne\.test/)
    const search = screen.getByRole('searchbox', { name: m.settings_members_search_label() })

    await user.type(search, 'Selina')

    const noMatches = await screen.findByTestId('list-search-no-matches')
    expect(noMatches).toHaveTextContent(m.settings_members_no_matches({ query: 'Selina' }))
    expect(screen.queryByText(m.settings_members_empty())).not.toBeInTheDocument()
    expect(screen.queryByTestId('members-table')).not.toBeInTheDocument()

    await user.click(within(noMatches).getByRole('button', { name: m.list_search_clear() }))

    await waitForMemberRow(/editor03@wayne\.test/)
    expect(search).toHaveValue('')
    // The action that held focus is gone, so focus returns to the search field.
    expect(search).toHaveFocus()
    expect(readTeamQueries(fetchMock).at(-1)?.has('search')).toBe(false)
  })

  it('clears the search from the field button and returns focus to the field', async () => {
    const user = userEvent.setup()
    vi.stubGlobal('fetch', makePagedTeamServer([OWNER, ...makeEditors(3)]))
    renderSection()
    await waitForMemberRow(/editor03@wayne\.test/)
    const search = screen.getByRole('searchbox', { name: m.settings_members_search_label() })

    await user.type(search, 'editor 01')
    await waitFor(() => expect(screen.queryByText(/editor03@wayne\.test/)).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: m.list_search_clear() }))

    await waitForMemberText(/editor03@wayne\.test/)
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()
  })

  it('returns to the previous page when suspending the only member on the last page', async () => {
    const user = userEvent.setup()
    const fetchMock = makePagedTeamServer([OWNER, ...makeEditors(25)])
    vi.stubGlobal('fetch', fetchMock)
    renderSection()
    await waitForMemberRow(/editor24@wayne\.test/)
    await user.click(within(activePagination()).getByRole('button', { name: /Next/ }))
    await waitForMemberText(/editor25@wayne\.test/)
    const lastRow = await waitForMemberRow(/editor25@wayne\.test/)

    await confirmMemberAction({
      user,
      row: lastRow,
      testId: 'member-suspend',
      confirmationName: /Suspend/,
    })

    await waitForMemberText(/editor24@wayne\.test/)
    expect(screen.queryByTestId('list-pagination')).not.toBeInTheDocument()
    expect(screen.getByTestId('members-inactive-toggle')).toHaveTextContent(
      m.settings_members_inactive_group({ count: 1 })
    )
    // The page shown is now the first, so the directory follows the server's clamped page.
    await waitFor(() => expect(readTeamQueries(fetchMock).at(-1)?.has('activePage')).toBe(false))
  })
})
