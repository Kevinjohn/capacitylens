import { render, screen, waitFor, within } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { expect, vi } from 'vitest'
import type { Mock } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { LocationProbe } from '@/test/LocationProbe'
import { AuthContext } from '@/auth/authContext'
import { PermissionContext } from '@/auth/permissionContext'
import type { Role } from '@capacitylens/shared/domain/access'
import { canMasqueradeAs } from '@capacitylens/shared/domain/access'
import { permissionValue } from '@/test/permissionGrants'
import type { AuthContextValue } from '@/auth/authContext'
import { DEFAULT_COMPANY_ID, jsonResponse } from '@/test/fixtures'
import { readFetchRequest } from '@/test/fetchRequests'
import type { FetchRequest } from '@/test/fetchRequests'
import type { TeamMember } from '@/account/teamAccessTypes'
import { useStore } from '@/store/useStore'
import { m } from '@/i18n'
import { MembersSection } from '@/components/team/MembersSection'
import { pageInvitationList, withMemberLists, withTeamPageFields } from '@/test/teamPageFields'

interface ConfirmMemberActionInput {
  user: User
  row: HTMLElement
  testId: string
  confirmationName: RegExp | string
}

/** A member response as the access tests send it: the registry's member, any field but the id and role optional. */
export type RawMember = Partial<TeamMember> & Pick<TeamMember, 'userId' | 'role'>

/** Builds a complete member fixture while leaving signInConfirmed absent unless requested; presence of that field determines whether sign-in tracking is reported enabled. `manage` defaults to the server's answer for an Owner or Admin reader: anyone but themselves and the Owner; `ownershipCandidate` to every active Admin; `needsApproval` to false. */
export function makeRawMember(
  overrides: Partial<RawMember> & { userId: string; role: RawMember['role'] },
  actorRole: Role = 'owner'
): RawMember {
  const status = overrides.status ?? 'active'
  const isSelf = overrides.isSelf ?? false
  return {
    status,
    createdAt: '2026-01-01T00:00:00.000Z',
    name: null,
    email: `${overrides.userId}@x.io`,
    isSelf,
    manage: !isSelf && overrides.role !== 'owner',
    mayMasquerade: status === 'active' && !isSelf && canMasqueradeAs(actorRole, overrides.role),
    // The server's answer for an admitted member: every active Admin may receive ownership.
    ownershipCandidate: overrides.role === 'admin' && status === 'active',
    // The server's answer while the member's admission approval stands.
    needsApproval: false,
    ...overrides,
  }
}

/** Answers one normalised request, given its encoded path and query, with a fresh Response. */
export type ApiHandler = (path: string, request: FetchRequest) => Response | Promise<Response>

/** A fetch fake whose `requests` lists every call in normalised form, in call order. */
export type ApiFetchMock = Mock<
  (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
> & {
  requests: FetchRequest[]
}

/**
 * Builds a fetch fake that normalises each call before handing it to `handler`. Member list reads
 * are answered from `handler`'s Team & access answer ({@link withMemberLists}), so a fixture
 * describes the member directory once; `memberLists: false` hands them to `handler` instead.
 */
export function fakeApiFetch(
  handler: ApiHandler,
  { memberLists = true }: { memberLists?: boolean } = {}
): ApiFetchMock {
  const requests: FetchRequest[] = []
  const answer = memberLists ? withMemberLists(handler) : handler
  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = await readFetchRequest(input, init)
    requests.push(request)
    return answer(request.path, request)
  })
  return Object.assign(mock, { requests })
}

type RouteHandler = ApiHandler

/** Builds a request mock with per-method/path-suffix overrides. Matching overrides replace defaults; an empty suffix matches all paths for that method. */
export function mockApi(
  members: RawMember[] | { status: number } = [],
  overrides: Record<string, RouteHandler> = {}
): ApiFetchMock {
  const defaults: Record<string, RouteHandler> = {
    'GET /team': () => {
      if ('status' in members) return jsonResponse({}, members.status)
      const actorRole = members.find((member) => member.isSelf)?.role ?? 'owner'
      return jsonResponse({
        data: withTeamPageFields({
          signInTrackingEnabled: members.some((member) => member.signInConfirmed !== undefined),
          members: members.map((member) => makeRawMember(member, actorRole)),
          resourceCandidates: useStore
            .getState()
            .data.resources.filter((resource) => resource.kind === 'person' && !resource.archivedAt)
            .map((resource) => ({
              resourceId: resource.id,
              label: resource.name ?? resource.jobTitle,
            })),
        }),
      })
    },
    // No open invitations unless a test answers the invitations list itself.
    'GET /invitations': (_url, request) =>
      jsonResponse(pageInvitationList([], request.url.searchParams)),
    'GET /api/v1/companies': () => {
      const self = Array.isArray(members) ? members.find((member) => member.isSelf) : undefined
      return jsonResponse({
        data: [{ id: DEFAULT_COMPANY_ID, name: 'Wayne Enterprises', role: self?.role ?? 'owner' }],
      })
    },
  }
  const routes = { ...defaults, ...overrides }
  return fakeApiFetch((url, request) => {
    // A route key without a query matches the path whatever query the request carries.
    const path = url.split('?')[0] ?? url
    for (const [key, handler] of Object.entries(routes)) {
      const space = key.indexOf(' ')
      const target = key.slice(space + 1)
      if (
        request.method === key.slice(0, space) &&
        (target.includes('?') ? url : path).endsWith(target)
      ) {
        return handler(url, request)
      }
    }

    return new Response(null, { status: 204 })
  })
}

/** Provides a stateful sign-in tracking response for team access tests. */
export function makeSignInTrackingApi(): ApiFetchMock {
  let trackingEnabled = false
  const members: RawMember[] = [
    { userId: 'me', role: 'owner', isSelf: true },
    { userId: 'ed', name: 'Clark Kent', email: 'clark@example.test', role: 'editor' },
  ]
  return fakeApiFetch((endpoint, request) => {
    if (endpoint.endsWith('/member-sign-in-tracking') && request.method === 'PUT') {
      trackingEnabled = (JSON.parse(String(request.body)) as { enabled: boolean }).enabled
      return jsonResponse({ data: { enabled: trackingEnabled } })
    }
    if (endpoint.endsWith('/team') && request.method === 'GET') {
      // Compute signInConfirmed from the live tracking setting so the response tests opt-in changes rather than a fixed per-member value.
      return jsonResponse({
        data: withTeamPageFields({
          signInTrackingEnabled: trackingEnabled,
          members: members.map((member) => ({
            status: 'active',
            createdAt: '2026-01-01T00:00:00.000Z',
            name: null,
            email: `${member.userId}@x.io`,
            isSelf: false,
            manage: member.isSelf !== true && member.role !== 'owner',
            mayMasquerade: member.isSelf !== true && member.role !== 'owner',
            ...member,
            signInConfirmed: trackingEnabled ? member.isSelf === true : null,
          })),
          resourceCandidates: [],
        }),
      })
    }
    return new Response(null, { status: 204 })
  })
}

/** Creates an auth context value for member section tests. */
export const makeAuthValue = (over: Partial<AuthContextValue> = {}): AuthContextValue => ({
  user: { id: 'me', email: 'me@x.io' },
  refreshAuth: async () => {},
  signOut: async () => {},
  ...over,
})

/** Renders the member section with the supplied authentication context and the caller's role grant. */
export function renderSection(authOverrides: Partial<AuthContextValue> = {}, role: Role = 'owner') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={makeAuthValue(authOverrides)}>
        <PermissionContext.Provider value={permissionValue(role)}>
          <MemoryRouter initialEntries={['/team']}>
            <MembersSection />
            <LocationProbe />
          </MemoryRouter>
        </PermissionContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  )
}

/** Represents the user-event interface used by the member section tests. */
export type User = ReturnType<typeof userEvent.setup>

/** Returns a defined value or throws with the supplied test context. */
export function requireValue<T>(value: T | undefined, context: string): T {
  if (value === undefined) throw new Error(`Expected ${context}`)
  return value
}

/** Returns a callback or throws with the supplied test context. */
export function requireCallback(value: (() => void) | null, context: string): () => void {
  if (value === null) throw new Error(`Expected ${context}`)
  return value
}

/** Opens a member's action menu. Portal items are queried from `screen`. */
export async function openMemberMenu(user: User, row: HTMLElement): Promise<void> {
  await user.click(within(row).getByTestId('member-menu'))
  await screen.findByText(m.settings_member_settings_heading())
}

/** Switches to suspended members and waits for their table. */
export async function openSuspendedMembers(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: m.settings_members_show_suspended() }))
  return screen.findByTestId('suspended-members-table')
}

/** Open a row's gear menu and choose one action by test id. */
export async function chooseMemberAction(
  user: User,
  row: HTMLElement,
  testId: string
): Promise<void> {
  await openMemberMenu(user, row)
  await user.click(screen.getByTestId(testId))
}

/** Selects a role in the edit dialog and saves the draft. No write occurs before Save. */
export async function saveRoleVia(user: User, row: HTMLElement, option: string): Promise<void> {
  await user.click(within(row).getByTestId('member-edit'))
  const dialog = await screen.findByRole('dialog')
  await user.click(within(dialog).getByRole('combobox'))
  await user.click(await screen.findByRole('option', { name: option }))
  await user.click(within(dialog).getByTestId('member-role-save'))
}

/** Finds a rendered member row whose email matches the supplied pattern. */
export async function waitForMemberRow(email: RegExp): Promise<HTMLElement> {
  const rows = await screen.findAllByTestId('member-row')
  return requireValue(
    rows.find((candidate) => within(candidate).queryByText(email)),
    `a member row matching ${email}`
  )
}

/** Confirms the selected member action in the alert dialog. */
export async function confirmMemberAction({
  user,
  row,
  testId,
  confirmationName,
}: ConfirmMemberActionInput): Promise<void> {
  await chooseMemberAction(user, row, testId)
  await user.click(
    within(screen.getByRole('alertdialog')).getByRole('button', { name: confirmationName })
  )
}

/** Test members representing an owner and editor with distinct permissions. */
export const ownerAndEditor: RawMember[] = [
  { userId: 'owner', role: 'owner' },
  { userId: 'me', role: 'admin', isSelf: true },
  { userId: 'ed', role: 'editor' },
]

/** Test members for an owner who is the only owner, plus an editor. */
export const soleOwnerAndEditor: RawMember[] = [
  { userId: 'me', role: 'owner', isSelf: true },
  { userId: 'ed', role: 'editor' },
]

/** Test members with names that exercise accessible row labels. */
export const accessibleNameMembers: RawMember[] = [
  { userId: 'me', role: 'owner', isSelf: true },
  {
    userId: 'alice',
    name: 'Barbara Gordon',
    email: 'alice@example.test',
    role: 'editor',
  },
  {
    userId: 'bob',
    name: 'James Gordon',
    email: 'bob@example.test',
    role: 'viewer',
  },
]

/** Expected accessible labels for the test members. */
export const accessibleMemberNames = [
  ['Barbara Gordon', 'Barbara Gordon (alice@example.test)'],
  ['James Gordon', 'James Gordon (bob@example.test)'],
] as const

interface AccessibleMemberControlsInput {
  user: User
  rows: HTMLElement[]
  name: string
  member: string
}

/** Checks that each member row exposes its expected accessible controls. */
export async function expectAccessibleMemberControls({
  user,
  rows,
  name,
  member,
}: AccessibleMemberControlsInput): Promise<void> {
  expect(screen.getByRole('button', { name: `Edit ${member}` })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: `More actions for ${member}` })).toBeInTheDocument()

  const row = requireValue(
    rows.find((candidate) => within(candidate).queryByText(name)),
    `the ${name} row in the members table`
  )
  await openMemberMenu(user, row)
  expect(screen.getByRole('button', { name: `Suspend ${member}` })).toBeInTheDocument()
  await user.keyboard('{Escape}')
}

/** Waits until the store notice matches the supplied message. */
export async function expectNotice(message: RegExp): Promise<void> {
  await waitFor(() => expect(useStore.getState().notice?.message).toMatch(message))
}
