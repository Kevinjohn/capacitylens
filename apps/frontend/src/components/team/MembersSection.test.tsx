import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resetStoreWithCompany, DEFAULT_COMPANY_ID } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { m } from '@/i18n'
import {
  chooseMemberAction,
  waitForMemberRow,
  mockApi,
  renderSection,
} from '@/test/MembersSectionTestKit'
import type { RawMember } from '@/test/MembersSectionTestKit'

const companyTransitionMocks = vi.hoisted(() => ({
  startMasquerade: vi.fn(async () => true),
}))

vi.mock('@/auth/companyTransition', () => ({
  startMasquerade: companyTransitionMocks.startMasquerade,
}))

beforeEach(async () => {
  companyTransitionMocks.startMasquerade.mockClear()
  await resetStoreWithCompany()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('MembersSection', () => {
  const members: RawMember[] = [
    { userId: 'me', role: 'owner', isSelf: true },
    { userId: 'ed', role: 'editor' },
  ]

  it('renders nothing when the members read returns 403', async () => {
    vi.stubGlobal('fetch', mockApi({ status: 403 }))
    const { container } = renderSection()

    await waitFor(() =>
      expect(container.querySelector('[data-testid="members-section"]')).toBeNull()
    )
    expect(screen.queryByRole('heading', { name: 'Members' })).not.toBeInTheDocument()
  })

  it('confirms Suspend before patching member status', async () => {
    const user = userEvent.setup()
    const fetchMock = mockApi(members)
    vi.stubGlobal('fetch', fetchMock)
    renderSection()

    const edRow = await waitForMemberRow(/ed@x\.io/)
    await chooseMemberAction(user, edRow, 'member-suspend')
    const dialog = screen.getByRole('alertdialog')
    expect(fetchMock.requests.map((request) => request.path)).not.toContainEqual(
      expect.stringContaining('/status')
    )

    await user.click(within(dialog).getByRole('button', { name: /Suspend/ }))
    await waitFor(() =>
      expect(fetchMock.requests).toContainEqual(
        expect.objectContaining({
          path: `/api/v1/companies/${DEFAULT_COMPANY_ID}/members/ed/status`,
          method: 'PATCH',
          body: JSON.stringify({ status: 'suspended' }),
        })
      )
    )
    await waitFor(() =>
      expect(useStore.getState().notice?.message).toBe(m.settings_members_status_changed())
    )
  })
})
