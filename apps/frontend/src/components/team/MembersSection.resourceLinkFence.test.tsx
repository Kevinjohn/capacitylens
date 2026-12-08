import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { m } from '@/i18n'
import { teamAccessApi } from '@/account/teamAccessApi'
import type { TeamMember, TeamSnapshot } from '@/account/teamAccessApi'
import { resetStoreWithCompany } from '@/test/fixtures'
import { holdCalls } from '@/test/holdCalls'
import { mockApi, renderSection, waitForMemberRow } from '@/test/MembersSectionTestKit'
import type { User } from '@/test/MembersSectionTestKit'

type MembersRead = Awaited<ReturnType<typeof teamAccessApi.listMembers>>
type LinkWrite = Awaited<ReturnType<typeof teamAccessApi.setMemberResourceLink>>
type UnlinkWrite = Awaited<ReturnType<typeof teamAccessApi.clearMemberResourceLink>>
type ResourceLinkInput = { resourceId: string; revision: string } | null

function normalizeLink(link: ResourceLinkInput = null): TeamMember['resourceLink'] {
  return link ? { resourceName: null, resourceStatus: 'active', ...link } : null
}

function makeMember(
  userId: string,
  name: string,
  resourceLink: ResourceLinkInput = null
): TeamMember {
  return {
    userId,
    role: userId === 'me' ? 'owner' : 'editor',
    status: 'active',
    manage: userId !== 'me',
    mayMasquerade: userId !== 'me',
    createdAt: '2026-01-01T00:00:00.000Z',
    name,
    email: `${userId}@x.io`,
    signInConfirmed: null,
    isSelf: userId === 'me',
    ownershipCandidate: false,
    needsApproval: false,
    resourceLink: normalizeLink(resourceLink),
  }
}

// One read of the active member list.
function makeRead(links: { ed?: ResourceLinkInput; bea?: ResourceLinkInput } = {}): MembersRead {
  const members = [
    makeMember('me', 'Selina Kyle'),
    makeMember('ed', 'Clark Kent', links.ed),
    makeMember('bea', 'Barbara Gordon', links.bea),
  ]
  const page = { currentPage: 1, perPage: 25, total: members.length }
  return { kind: 'ok', status: 200, value: { members, page } }
}

const TEAM: TeamSnapshot = {
  viewerRole: 'owner',
  linkedResourceIds: [],
  ownershipCandidates: [],
  signInTrackingEnabled: false,
  resourceCandidates: [
    { resourceId: 'r-bruce', label: 'Bruce Wayne' },
    { resourceId: 'r-diana', label: 'Diana Prince' },
  ],
  invites: [],
  admissionRequests: [],
}

const bruce = { resourceId: 'r-bruce', revision: 'rev-2' }
const diana = { resourceId: 'r-diana', revision: 'rev-3' }

// Answers the Team read and the suspended list at once, the first active list read with
// `initialRead`, and holds every later active list read until the test settles it.
function controlRequests(initialRead = makeRead()) {
  const reads = holdCalls<MembersRead>()
  const writes = holdCalls<LinkWrite>()
  const unlinks = holdCalls<UnlinkWrite>()
  vi.spyOn(teamAccessApi, 'getTeam').mockResolvedValue({ kind: 'ok', status: 200, value: TEAM })
  let first = true
  const listMembers = vi.spyOn(teamAccessApi, 'listMembers').mockImplementation((_, query) => {
    if (query.status === 'suspended') {
      const page = { currentPage: 1, perPage: 25, total: 0 }
      return Promise.resolve({ kind: 'ok', status: 200, value: { members: [], page } })
    }
    if (first) {
      first = false
      return Promise.resolve(initialRead)
    }
    return new Promise((resolve) => reads.calls.push(resolve))
  })
  const activeReads = () =>
    listMembers.mock.calls.filter(([, query]) => query.status === 'active').length
  const setLink = vi
    .spyOn(teamAccessApi, 'setMemberResourceLink')
    .mockImplementation(() => new Promise((resolve) => writes.calls.push(resolve)))
  vi.spyOn(teamAccessApi, 'clearMemberResourceLink').mockImplementation(
    () => new Promise((resolve) => unlinks.calls.push(resolve))
  )
  return { reads, writes, unlinks, activeReads, setLink }
}

async function openResourceDialog(user: User, email: RegExp): Promise<HTMLElement> {
  const row = await waitForMemberRow(email)
  await user.click(within(row).getByTestId('member-resource-menu'))
  return screen.findByRole('dialog')
}

function getSelector(dialog: HTMLElement): HTMLElement {
  return within(dialog).getByRole('combobox', { name: /choose Resource/i })
}

async function choosePerson(user: User, dialog: HTMLElement, name: string): Promise<void> {
  await user.click(getSelector(dialog))
  await user.click(await screen.findByRole('option', { name }))
}

async function closeDialog(user: User, dialog: HTMLElement): Promise<void> {
  await user.click(within(dialog).getByRole('button', { name: /close/i }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

// Clark's unknown write starts a read that stays held; Barbara then writes while that read is in flight.
async function startBarbaraWriteDuringClarkRead(user: User) {
  const requests = controlRequests()
  renderSection()
  const edDialog = await openResourceDialog(user, /ed@x\.io/)
  await choosePerson(user, edDialog, 'Bruce Wayne')
  await requests.writes.settleNext({ kind: 'unknown', status: 409, message: null })
  await waitFor(() => expect(requests.activeReads()).toBe(2))
  await closeDialog(user, edDialog)
  const beaDialog = await openResourceDialog(user, /bea@x\.io/)
  await choosePerson(user, beaDialog, 'Diana Prince')
  return { ...requests, beaDialog }
}

beforeEach(async () => {
  await resetStoreWithCompany()
  vi.stubGlobal('fetch', mockApi())
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('MembersSection — resource link read fence', () => {
  it('releases a confirmed link once the member list is read again', async () => {
    const user = userEvent.setup()
    const { reads, writes, activeReads, setLink } = controlRequests()
    renderSection()
    const dialog = await openResourceDialog(user, /ed@x\.io/)
    await choosePerson(user, dialog, 'Bruce Wayne')
    expect(getSelector(dialog)).toBeDisabled()
    expect(within(dialog).getByRole('status')).toHaveTextContent(m.settings_members_updating())

    await writes.settleNext({ kind: 'ok', status: 200, value: bruce })
    await waitFor(() => expect(activeReads()).toBe(2))
    expect(getSelector(dialog)).toBeDisabled()
    await reads.settleNext(makeRead({ ed: bruce }))
    await waitFor(() => expect(getSelector(dialog)).toBeEnabled())
    expect(within(dialog).getByRole('status')).toHaveTextContent('Resource link updated.')

    await choosePerson(user, dialog, 'Diana Prince')
    expect(setLink).toHaveBeenLastCalledWith(
      expect.any(Function),
      expect.objectContaining({ resourceId: 'r-diana', expectedRevision: 'rev-2' })
    )
  })

  it('fences on a fresh read when a write finishes while an earlier team read is in flight', async () => {
    const user = userEvent.setup()
    const { reads, writes, activeReads, beaDialog } = await startBarbaraWriteDuringClarkRead(user)
    await writes.settleNext({ kind: 'ok', status: 200, value: diana })
    await waitFor(() => expect(activeReads()).toBe(3))
    expect(getSelector(beaDialog)).toBeDisabled()

    await reads.settleNext(makeRead({ ed: bruce }))
    expect(getSelector(beaDialog)).toBeDisabled()

    await reads.settleNext(makeRead({ ed: bruce, bea: diana }))
    await waitFor(() => expect(getSelector(beaDialog)).toBeEnabled())
  })

  it('keeps an in-flight request pending across closing and reopening the dialog', async () => {
    const user = userEvent.setup()
    const { reads, writes, activeReads } = controlRequests()
    renderSection()
    const dialog = await openResourceDialog(user, /ed@x\.io/)
    await choosePerson(user, dialog, 'Bruce Wayne')
    await closeDialog(user, dialog)

    const sendingDialog = await openResourceDialog(user, /ed@x\.io/)
    expect(getSelector(sendingDialog)).toBeDisabled()
    await writes.settleNext({ kind: 'ok', status: 200, value: bruce })
    await waitFor(() => expect(activeReads()).toBe(2))
    await reads.settleNext(makeRead({ ed: bruce }))
    await waitFor(() => expect(getSelector(sendingDialog)).toBeEnabled())
    expect(within(sendingDialog).getByRole('status')).toHaveTextContent('Resource link updated.')
  })

  it('clears a finished success on reopen but keeps an unknown outcome', async () => {
    const user = userEvent.setup()
    const { reads, writes } = controlRequests()
    renderSection()
    const dialog = await openResourceDialog(user, /ed@x\.io/)
    await choosePerson(user, dialog, 'Bruce Wayne')
    await writes.settleNext({ kind: 'ok', status: 200, value: bruce })
    await reads.settleNext(makeRead({ ed: bruce }))
    await waitFor(() =>
      expect(within(dialog).getByRole('status')).toHaveTextContent('Resource link updated.')
    )
    await closeDialog(user, dialog)
    const reopened = await openResourceDialog(user, /ed@x\.io/)
    expect(within(reopened).getByRole('status')).toBeEmptyDOMElement()

    await choosePerson(user, reopened, 'Diana Prince')
    await writes.settleNext({ kind: 'unknown', status: 409, message: null })
    await reads.settleNext(makeRead({ ed: diana }))
    await waitFor(() => expect(getSelector(reopened)).toBeEnabled())
    await closeDialog(user, reopened)
    const afterUnknown = await openResourceDialog(user, /ed@x\.io/)
    expect(within(afterUnknown).getByRole('alert')).toHaveTextContent(
      m.settings_member_resource_unknown()
    )
  })

  // Revisions alone cannot tell this refresh apart: before the write and after the concurrent
  // unlink, the member has no link and so no revision.
  it('releases on the fresh read after a concurrent unlink conflict and retries from no link', async () => {
    const user = userEvent.setup()
    const { reads, writes, setLink } = controlRequests()
    renderSection()
    const dialog = await openResourceDialog(user, /ed@x\.io/)
    await choosePerson(user, dialog, 'Bruce Wayne')
    await writes.settleNext({ kind: 'unknown', status: 409, message: null })
    await waitFor(() => expect(getSelector(dialog)).toBeDisabled())

    await reads.settleNext(makeRead({ ed: null }))
    await waitFor(() => expect(getSelector(dialog)).toBeEnabled())
    expect(within(dialog).getByRole('status')).toBeEmptyDOMElement()
    await choosePerson(user, dialog, 'Bruce Wayne')
    expect(setLink).toHaveBeenCalledTimes(2)
    expect(setLink).toHaveBeenLastCalledWith(
      expect.any(Function),
      expect.objectContaining({ resourceId: 'r-bruce', expectedRevision: null })
    )
  })

  it('keeps a write that is still sending pending across a failed member read', async () => {
    const user = userEvent.setup()
    const { reads, writes, activeReads } = controlRequests()
    renderSection()
    // Barbara's unknown write requests the read that fails while Clark's write is sending.
    const beaDialog = await openResourceDialog(user, /bea@x\.io/)
    await choosePerson(user, beaDialog, 'Diana Prince')
    await writes.settleNext({ kind: 'unknown', status: 409, message: null })
    await closeDialog(user, beaDialog)
    const edDialog = await openResourceDialog(user, /ed@x\.io/)
    await choosePerson(user, edDialog, 'Bruce Wayne')
    await closeDialog(user, edDialog)
    await reads.settleNext({ kind: 'rejected', status: 500, message: null })
    await user.click(await screen.findByRole('button', { name: m.settings_members_retry() }))
    await reads.settleNext(makeRead({ bea: diana }))

    const reopened = await openResourceDialog(user, /ed@x\.io/)
    expect(getSelector(reopened)).toBeDisabled()
    await writes.settleNext({ kind: 'ok', status: 200, value: bruce })
    await waitFor(() => expect(activeReads()).toBe(4))
    await reads.settleNext(makeRead({ bea: diana, ed: bruce }))
    await waitFor(() => expect(getSelector(reopened)).toBeEnabled())
  })

  it('keeps every link fenced until a member read after a failed one succeeds', async () => {
    const user = userEvent.setup()
    const { reads, writes, activeReads } = controlRequests()
    renderSection()
    // Barbara's unknown write triggers a reload that fails while Clark's write is still in flight.
    const beaDialog = await openResourceDialog(user, /bea@x\.io/)
    await choosePerson(user, beaDialog, 'Diana Prince')
    await writes.settleNext({ kind: 'unknown', status: 409, message: null })
    await closeDialog(user, beaDialog)

    const edDialog = await openResourceDialog(user, /ed@x\.io/)
    await choosePerson(user, edDialog, 'Bruce Wayne')
    await reads.settleNext({ kind: 'rejected', status: 500, message: null })
    expect(await screen.findByRole('button', { name: m.settings_members_retry() })).toBeVisible()

    // Clark's write succeeds while the member list read is failing: Barbara's fence holds until a
    // fresh read actually succeeds.
    await writes.settleNext({ kind: 'ok', status: 200, value: bruce })
    await waitFor(() => expect(activeReads()).toBe(3))
    expect(getSelector(edDialog)).toBeDisabled()

    await reads.settleNext(makeRead({ bea: diana, ed: bruce }))
    await waitFor(() => expect(getSelector(edDialog)).toBeEnabled())
    await closeDialog(user, edDialog)

    const beaReopened = await openResourceDialog(user, /bea@x\.io/)
    expect(getSelector(beaReopened)).toBeEnabled()
  })
})
