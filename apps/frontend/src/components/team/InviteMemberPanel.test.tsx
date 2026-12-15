import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { InvitationRole } from '@capacitylens/shared/account/types'
import type { Role } from '@capacitylens/shared/domain/access'
import type { TeamInvitation } from '@/account/teamAccessTypes'
import { InviteMemberPanel } from './InviteMemberPanel'
import type { InvitationListState } from './useInvitationList'

type InvitePanelProps = React.ComponentProps<typeof InviteMemberPanel>

function renderInvite(overrides: Partial<InvitePanelProps> = {}) {
  const props: InvitePanelProps = {
    inviteDialogOpen: false,
    closeInviteDialog: vi.fn(),
    busy: false,
    inviteRole: 'editor' satisfies InvitationRole,
    setInviteRole: vi.fn(),
    invitationPreauthorizedEmail: '',
    setInvitationPreauthorizedEmail: vi.fn(),
    error: null,
    errorField: null,
    errorId: 'invite-error',
    clear: vi.fn(),
    submitInvite: vi.fn(async () => {}),
    invitations: listOf([]),
    renderedAt: Date.now(),
    revokeInvite: vi.fn(async () => {}),
    resendInvite: vi.fn(async () => {}),
    roleOptions: [{ value: 'editor' satisfies Role, label: 'Editor' }],
    ...overrides,
  }
  render(<InviteMemberPanel {...props} />)
  return props
}

// One settled page holding `invitations`, as the invitations list read answers it.
function listOf(
  invitations: TeamInvitation[],
  overrides: Partial<InvitationListState> = {}
): InvitationListState {
  return {
    query: { page: 1, search: '' },
    searchInput: '',
    setSearchInput: vi.fn(),
    clearSearch: vi.fn(),
    setPage: vi.fn(),
    data: { invitations, page: { currentPage: 1, perPage: 25, total: invitations.length } },
    showingPreviousPage: false,
    error: null,
    reload: vi.fn(async () => {}),
    ...overrides,
  }
}

const invitation = (overrides: Partial<TeamInvitation>): TeamInvitation => ({
  id: '1',
  role: 'editor',
  preauthEmail: 'diana@example.com',
  expiresAt: '2099-01-01T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
})

describe('InviteMemberPanel creation guidance', () => {
  it('places creation guidance inside the invite dialog', () => {
    renderInvite({ inviteDialogOpen: true })

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAccessibleName('Invite someone')
    expect(dialog).toHaveAccessibleDescription(/emails each invitation/)
    expect(screen.getAllByText(/emails each invitation/)).toHaveLength(1)
    expect(dialog.querySelectorAll('[data-product-layout="label-control"]')).toHaveLength(2)
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('requires a plain Email field', () => {
    renderInvite({ inviteDialogOpen: true })

    expect(screen.getByLabelText('Email')).toBe(screen.getByTestId('invite-preauth'))
    expect(screen.getByTestId('invite-preauth')).toHaveAttribute('aria-required', 'true')
    expect(screen.getByTestId('invite-preauth')).not.toHaveAttribute('aria-describedby')
  })

  it('associates only the conditional error with Email', () => {
    renderInvite({
      inviteDialogOpen: true,
      error: 'Enter a valid email address.',
      errorField: 'invite',
    })

    expect(screen.getByTestId('invite-preauth')).toHaveAttribute('aria-describedby', 'invite-error')
  })

  it('shows a copyable single-use invite link dialog, handles clipboard failure, and closes when Done is clicked', async () => {
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    const clearIssuedInviteLink = vi.fn()
    const writeText = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('Clipboard denied'))
      .mockResolvedValueOnce(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    try {
      renderInvite({
        issuedInviteLink: {
          id: 1,
          email: 'diana@example.com',
          url: 'https://capacitylens.example/invitation#token=abc123',
        },
        clearIssuedInviteLink,
      })

      const dialog = screen.getByRole('dialog')
      expect(dialog).toHaveAccessibleName('Copy invitation link')
      expect(dialog).toHaveAccessibleDescription(/diana@example\.com/)
      expect(screen.getByTestId('invite-link-input')).toHaveValue(
        'https://capacitylens.example/invitation#token=abc123'
      )

      await userEvent.click(screen.getByTestId('invite-link-copy'))
      expect(screen.getByText(/Could not copy automatically/i)).toBeVisible()

      await userEvent.click(screen.getByTestId('invite-link-copy'))
      expect(writeText).toHaveBeenCalledWith('https://capacitylens.example/invitation#token=abc123')
      expect(screen.getByTestId('invite-link-copy')).toHaveTextContent('Copied')

      await userEvent.click(screen.getByTestId('invite-link-done'))
      expect(clearIssuedInviteLink).toHaveBeenCalledOnce()
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, 'clipboard', originalClipboard)
      } else {
        Reflect.deleteProperty(navigator, 'clipboard')
      }
    }
  })
})

describe('InviteMemberPanel outstanding invites', () => {
  it('shows outstanding invitations outside the invite dialog', () => {
    renderInvite({ invitations: listOf([invitation({})]) })

    const section = screen.getByRole('region', { name: 'Invitations' })
    expect(within(section).getByRole('heading', { name: 'Invitations' })).toBeVisible()
    expect(within(section).getByRole('table', { name: 'Outstanding invites' })).toBeVisible()
    expect(screen.queryByTestId('invite-preauth')).not.toBeInTheDocument()
  })

  it('shows that the initial invitation read is in progress', () => {
    renderInvite({ invitations: listOf([], { data: undefined }) })

    const section = screen.getByRole('region', { name: 'Invitations' })
    expect(section).toHaveAttribute('aria-busy', 'true')
    expect(within(section).getByText('Loading invitations…')).toBeVisible()
    expect(within(section).queryByText('No outstanding invitations.')).not.toBeInTheDocument()
  })

  it('shows an empty message when there are no outstanding invitations', () => {
    renderInvite({ invitations: listOf([]) })

    const section = screen.getByRole('region', { name: 'Invitations' })
    expect(within(section).getByText('No outstanding invitations.')).toBeVisible()
    expect(within(section).queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('keeps the order the server sent and offers resend and revoke only while live', () => {
    renderInvite({
      renderedAt: Date.parse('2026-06-01T00:00:00.000Z'),
      invitations: listOf([
        invitation({ id: '2', role: 'admin', preauthEmail: 'same@example.com' }),
        invitation({
          id: '3',
          role: 'admin',
          preauthEmail: 'same@example.com',
          expiresAt: '2026-01-01T00:00:00.000Z',
        }),
        invitation({ id: '4', role: 'viewer', preauthEmail: 'viewer@example.com' }),
      ]),
    })

    const table = within(screen.getByTestId('outstanding-invites')).getByRole('table')
    const headers = within(table).getAllByRole('columnheader')
    expect(headers.map((header) => header.textContent)).toEqual(['Email', 'Role', 'Actions'])
    expect(headers.every((header) => header.getAttribute('scope') === 'col')).toBe(true)
    const rows = within(table).getAllByTestId('invite-row')
    expect(rows.map((row) => within(row).getAllByRole('cell')[0]?.textContent)).toEqual([
      expect.stringContaining('same@example.com'),
      expect.stringContaining('same@example.com'),
      expect.stringContaining('viewer@example.com'),
    ])
    expect(rows[0]).toHaveTextContent(/expires/i)
    expect(rows[1]).toHaveTextContent(/expired/i)
    expect(within(table).getAllByTestId('invite-resend')).toHaveLength(2)
    expect(rows[1]?.querySelector('[data-testid="invite-resend"]')).toBeNull()
    expect(
      within(table).getByRole('button', { name: 'Revoke the invitation to same@example.com' })
    ).toBeVisible()
    expect(
      within(table).getByRole('button', { name: 'Revoke the invitation to viewer@example.com' })
    ).toBeVisible()
    expect(within(table).getAllByTestId('invite-revoke')).toHaveLength(2)
  })

  it('resends the chosen invitation', async () => {
    const props = renderInvite({ invitations: listOf([invitation({})]) })

    await userEvent.click(
      screen.getByRole('button', { name: 'Resend the invitation to diana@example.com' })
    )

    expect(props.resendInvite).toHaveBeenCalledWith(invitation({}))
  })

  it('hides the list while there are no invitations and no search', () => {
    renderInvite()

    expect(screen.queryByTestId('outstanding-invites')).not.toBeInTheDocument()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('keeps the search field and says the search matched nothing', async () => {
    const list = listOf([], { query: { page: 1, search: 'selina' }, searchInput: 'selina' })
    renderInvite({ invitations: list })

    const search = screen.getByRole('searchbox', { name: 'Search outstanding invites' })
    expect(search).toHaveValue('selina')
    const noMatches = screen.getByTestId('list-search-no-matches')
    expect(noMatches).toHaveTextContent('No outstanding invites match “selina”.')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    await userEvent.click(within(noMatches).getByRole('button', { name: 'Clear search' }))
    expect(list.clearSearch).toHaveBeenCalledOnce()
    expect(search).toHaveFocus()
  })

  it('pages with the list footer once the invitations do not fit on one page', async () => {
    const list = listOf([invitation({})], {
      data: {
        invitations: [invitation({})],
        page: { currentPage: 1, perPage: 25, total: 26 },
      },
    })
    renderInvite({ invitations: list })

    const pages = screen.getByRole('navigation', { name: 'Outstanding invite pages' })
    await userEvent.click(within(pages).getByRole('button', { name: /Next/ }))
    expect(list.setPage).toHaveBeenCalledWith(2)
  })

  it('shows a failed read with Retry, which reads the list again', async () => {
    const list = listOf([], { data: undefined, error: 'Could not load outstanding invites (503).' })
    renderInvite({ invitations: list })

    expect(screen.getByTestId('outstanding-invites')).toHaveTextContent(
      'Could not load outstanding invites (503).'
    )
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(list.reload).toHaveBeenCalledOnce()
  })
})
