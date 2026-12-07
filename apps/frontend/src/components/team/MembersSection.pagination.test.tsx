import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { m } from '@/i18n'
import { DEFAULT_COMPANY_ID, jsonResponse, resetStoreWithCompany } from '@/test/fixtures'
import {
  chooseMemberAction,
  confirmMemberAction,
  findSuspendedTable,
  renderSection,
  waitForMemberRow,
} from '@/test/MembersSectionTestKit'
import type { RawMember } from '@/test/MembersSectionTestKit'
import { makeEditors, makePagedTeamServer, readMemberListQueries } from '@/test/pagedTeamServer'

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

// The footer of the Members list, not the suspended members list.
const footerSummary = (text: string) =>
  within(within(screen.getByTestId('members-section')).getByTestId('list-pagination')).getByText(
    text
  )

const activeReads = (fetchMock: Parameters<typeof readMemberListQueries>[0]) =>
  readMemberListQueries(fetchMock, 'active')

// The results status region is not the visible footer summary, which carries no role.
const announced = (text: string) =>
  screen.getAllByRole('status').some((element) => element.textContent === text)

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
      footerSummary(m.pagination_showing_range({ first: 1, last: 25, total: 30 }))
    ).toBeInTheDocument()
    const pages = activePagination()
    expect(within(pages).queryAllByRole('link')).toHaveLength(0)
    expect(
      within(pages).getByRole('button', { name: m.pagination_page({ page: 1 }) })
    ).toHaveAttribute('aria-current', 'page')
    expect(within(pages).getByRole('button', { name: /Previous/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    )

    await user.click(within(pages).getByRole('button', { name: /Next/ }))

    await waitForMemberText(/editor29@wayne\.test/)
    expect(screen.queryByText(/editor24@wayne\.test/)).not.toBeInTheDocument()
    expect(
      footerSummary(m.pagination_showing_range({ first: 26, last: 30, total: 30 }))
    ).toBeInTheDocument()
    expect(within(activePagination()).getByRole('button', { name: /Next/ })).toHaveAttribute(
      'aria-disabled',
      'true'
    )
    expect(activeReads(fetchMock).at(-1)?.get('page')).toBe('2')
    // Focus stays on Next, so the new range is announced instead of read from the footer.
    expect(announced(m.pagination_showing_range({ first: 26, last: 30, total: 30 }))).toBe(true)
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
    const lastRead = activeReads(fetchMock).at(-1)
    expect(lastRead?.get('search')).toBe('EDITOR 07')
    expect(lastRead?.has('page')).toBe(false)
    // The search is sent once, after typing pauses, rather than once per key.
    expect(activeReads(fetchMock).filter((query) => query.has('search'))).toHaveLength(1)
    // The suspended list keeps its own search.
    expect(
      readMemberListQueries(fetchMock, 'suspended').every((query) => !query.has('search'))
    ).toBe(true)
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
    expect(activeReads(fetchMock).at(-1)?.has('search')).toBe(false)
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
    expect(await findSuspendedTable()).toHaveTextContent(/editor25@wayne\.test/)
    // The page shown is now the first, so the directory follows the server's clamped page.
    await waitFor(() => expect(activeReads(fetchMock).at(-1)?.has('page')).toBe(false))
  })

  it('searches each list on its own and says which list has no match', async () => {
    const user = userEvent.setup()
    const fetchMock = makePagedTeamServer([
      OWNER,
      ...makeEditors(3),
      {
        userId: 'harvey',
        role: 'viewer',
        name: 'Harvey Dent',
        email: 'harvey@gotham.test',
        status: 'suspended',
      },
    ])
    vi.stubGlobal('fetch', fetchMock)
    renderSection()
    await waitForMemberRow(/editor03@wayne\.test/)

    await user.type(
      screen.getByRole('searchbox', { name: m.settings_members_search_label() }),
      'Harvey'
    )

    const noMatches = await screen.findByTestId('list-search-no-matches')
    expect(noMatches).toHaveTextContent(m.settings_members_no_matches({ query: 'Harvey' }))
    expect(announced(m.settings_members_no_matches({ query: 'Harvey' }))).toBe(true)
    // The suspended list keeps showing every suspended member.
    expect(await findSuspendedTable()).toHaveTextContent(/harvey@gotham\.test/)

    await user.type(
      screen.getByRole('searchbox', { name: m.settings_members_suspended_search_label() }),
      'Selina'
    )

    const suspendedSection = screen.getByTestId('suspended-members-section')
    expect(await within(suspendedSection).findByTestId('list-search-no-matches')).toHaveTextContent(
      m.settings_members_suspended_no_matches({ query: 'Selina' })
    )
    expect(announced(m.settings_members_suspended_no_matches({ query: 'Selina' }))).toBe(true)
    expect(readMemberListQueries(fetchMock, 'suspended').at(-1)?.get('search')).toBe('Selina')
    expect(activeReads(fetchMock).at(-1)?.get('search')).toBe('Harvey')
  })

  it('pages the suspended list on its own', async () => {
    const user = userEvent.setup()
    const suspended = Array.from({ length: 27 }, (_, index): RawMember => {
      const label = String(index + 1).padStart(2, '0')
      return {
        userId: `former-${label}`,
        role: 'viewer',
        name: `Former ${label}`,
        email: `former${label}@gotham.test`,
        status: 'suspended',
      }
    })
    const fetchMock = makePagedTeamServer([OWNER, ...makeEditors(2), ...suspended])
    vi.stubGlobal('fetch', fetchMock)
    renderSection()
    await findSuspendedTable()

    const pages = screen.getByRole('navigation', { name: m.settings_members_pages_suspended() })
    await user.click(within(pages).getByRole('button', { name: /Next/ }))

    await waitForMemberText(/former27@gotham\.test/)
    expect(readMemberListQueries(fetchMock, 'suspended').at(-1)?.get('page')).toBe('2')
    expect(activeReads(fetchMock).every((query) => !query.has('page'))).toBe(true)
    expect(announced(m.pagination_showing_range({ first: 26, last: 27, total: 27 }))).toBe(true)
  })

  it('keeps the suspended list and its focus while a cleared search loads', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      makePagedTeamServer([
        OWNER,
        ...makeEditors(3),
        { userId: 'harvey', role: 'viewer', name: 'Harvey Dent', status: 'suspended' },
      ])
    )
    renderSection()
    await findSuspendedTable()
    const suspendedSection = screen.getByTestId('suspended-members-section')
    const suspendedSearch = screen.getByRole('searchbox', {
      name: m.settings_members_suspended_search_label(),
    })
    await user.type(suspendedSearch, 'Selina')
    await within(suspendedSection).findByTestId('list-search-no-matches')
    // A Members search makes the cleared suspended search a combination never read before.
    await user.type(
      screen.getByRole('searchbox', { name: m.settings_members_search_label() }),
      'editor'
    )
    await waitFor(() => expect(screen.getAllByTestId('member-row')).toHaveLength(3))
    let removed = false
    const watcher = new MutationObserver(() => {
      if (!suspendedSection.isConnected) removed = true
    })
    watcher.observe(document.body, { childList: true, subtree: true })

    await user.click(
      within(within(suspendedSection).getByTestId('list-search-no-matches')).getByRole('button', {
        name: m.list_search_clear(),
      })
    )

    expect(await findSuspendedTable()).toHaveTextContent('Harvey Dent')
    watcher.disconnect()
    expect(removed).toBe(false)
    expect(suspendedSearch).toHaveFocus()
  })

  it('announces a list only once its search is sent, not while typing', async () => {
    const user = userEvent.setup()
    const suspended = Array.from({ length: 27 }, (_, index): RawMember => {
      const label = String(index + 1).padStart(2, '0')
      return {
        userId: `former-${label}`,
        role: 'viewer',
        name: `Former ${label}`,
        email: `former${label}@gotham.test`,
        status: 'suspended',
      }
    })
    vi.stubGlobal('fetch', makePagedTeamServer([OWNER, ...makeEditors(29), ...suspended]))
    renderSection()
    await findSuspendedTable()
    const activeRange = m.pagination_showing_range({ first: 1, last: 25, total: 30 })
    expect(announced(activeRange)).toBe(true)

    await user.type(
      screen.getByRole('searchbox', { name: m.settings_members_suspended_search_label() }),
      'Former 0'
    )

    expect(announced(activeRange)).toBe(true)
    expect(announced(m.pagination_showing_range({ first: 1, last: 25, total: 27 }))).toBe(false)
    await waitFor(() =>
      expect(announced(m.pagination_showing_range({ first: 1, last: 9, total: 9 }))).toBe(true)
    )
  })

  it('offers every member again when a search cannot be read', async () => {
    const user = userEvent.setup()
    const server = makePagedTeamServer([OWNER, ...makeEditors(3)])
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(
          input instanceof Request ? input.url : String(input),
          'http://localhost'
        )
        if (url.searchParams.get('search') === 'Bane') return jsonResponse({}, 500)
        return server(input, init)
      })
    )
    renderSection()
    await waitForMemberRow(/editor03@wayne\.test/)

    await user.type(
      screen.getByRole('searchbox', { name: m.settings_members_search_label() }),
      'Bane'
    )
    await user.click(await screen.findByRole('button', { name: m.settings_members_show_all() }))

    await waitForMemberRow(/editor03@wayne\.test/)
    expect(screen.getByRole('searchbox', { name: m.settings_members_search_label() })).toHaveValue(
      ''
    )
  })

  it('keeps the invitation draft when a search cannot be read', async () => {
    const user = userEvent.setup()
    const server = makePagedTeamServer([OWNER, ...makeEditors(3)])
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(
          input instanceof Request ? input.url : String(input),
          'http://localhost'
        )
        if (url.searchParams.get('search') === 'Bane') return jsonResponse({}, 500)
        return server(input, init)
      })
    )
    renderSection()
    await waitForMemberRow(/editor03@wayne\.test/)
    await user.click(screen.getByTestId('invite-open'))
    await user.type(await screen.findByTestId('invite-preauth'), 'diana@themyscira.test')
    await user.click(
      within(screen.getByRole('dialog', { name: 'Invite someone' })).getByRole('button', {
        name: 'Cancel',
      })
    )

    await user.type(
      screen.getByRole('searchbox', { name: m.settings_members_search_label() }),
      'Bane'
    )
    await user.click(await screen.findByRole('button', { name: m.settings_members_show_all() }))
    await waitForMemberRow(/editor03@wayne\.test/)
    await user.click(screen.getByTestId('invite-open'))

    expect(await screen.findByTestId('invite-preauth')).toHaveValue('diana@themyscira.test')
  })

  it('stays on a page the server once clamped after members return to it', async () => {
    const user = userEvent.setup()
    const fetchMock = makePagedTeamServer([OWNER, ...makeEditors(25)])
    vi.stubGlobal('fetch', fetchMock)
    renderSection()
    await waitForMemberRow(/editor24@wayne\.test/)
    await user.click(within(activePagination()).getByRole('button', { name: /Next/ }))
    const lastRow = await waitForMemberRow(/editor25@wayne\.test/)
    await confirmMemberAction({
      user,
      row: lastRow,
      testId: 'member-suspend',
      confirmationName: /Suspend/,
    })
    await waitFor(() => expect(screen.queryByTestId('list-pagination')).not.toBeInTheDocument())

    const suspendedRow = within(await findSuspendedTable())
      .getByText(/editor25@wayne\.test/)
      .closest('tr') as HTMLElement
    await chooseMemberAction(user, suspendedRow, 'member-restore')
    const dialog = screen.queryByRole('alertdialog')
    if (dialog) await user.click(within(dialog).getByRole('button', { name: /Restore/ }))
    await waitFor(() => expect(activePagination()).toBeInTheDocument())

    // The cached second page still says the server sent page 1; the fresh read must win.
    await user.click(within(activePagination()).getByRole('button', { name: /Next/ }))

    await waitForMemberText(/editor25@wayne\.test/)
    await waitFor(() =>
      expect(
        footerSummary(m.pagination_showing_range({ first: 26, last: 26, total: 26 }))
      ).toBeInTheDocument()
    )
    expect(activeReads(fetchMock).at(-1)?.get('page')).toBe('2')
  })
})
