import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { MembershipStatus } from '@capacitylens/shared/account/types'
import { useAuth } from '@/auth/authContext'
import { m } from '@/i18n'
import { useStore } from '@/store/useStore'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { ListPagination } from '@/components/common/ListPagination'
import { ListResultsStatus } from '@/components/common/ListResultsStatus'
import { ListSearchInput, ListSearchNoMatches } from '@/components/common/ListSearch'
import { resolvePageRange } from '@/components/common/listPagination'
import { InviteMemberPanel } from './InviteMemberPanel'
import { MemberConfirmations } from './MemberConfirmations'
import { MemberRow } from './MemberRow'
import { useMembersOrchestration } from './useMembersOrchestration'
import type { TeamMember } from '@/account/teamAccessApi'
import type { MemberListState } from './useMemberList'

// Member controls require an authoritative Owner/Admin directory read, while server authorization remains independent. Fresh invitation secrets are displayed once and never read back.

/** Shows member administration only after the members read authorizes the authenticated user. Ordinary controls exclude ownership changes, which use the transfer ceremony. */
export function MembersSection() {
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const { user } = useAuth()
  const generation = useStore((state) =>
    state.masquerade.kind === 'inactive' ? 0 : state.masquerade.generation
  )
  const scope = JSON.stringify([user?.id ?? null, activeCompanyId, generation])
  return <CompanyMembersSection key={scope} activeCompanyId={activeCompanyId} />
}

// Member intent belongs to one user, company and projection lifetime.
function CompanyMembersSection({ activeCompanyId }: { activeCompanyId: string | null }) {
  const { setActionStatusElement, ...orchestration } = useMembersOrchestration(activeCompanyId)

  if (!orchestration.enabled) return null
  // Privileged controls stay fail-closed until the current company's members read authorizes this
  // section. A 403 remains hidden, and a switch cannot briefly expose the next company's form while
  // its authorization request is still pending.
  const snapshot =
    orchestration.directory.kind === 'ready'
      ? orchestration.directory.snapshot
      : orchestration.directory.kind === 'error' &&
          orchestration.directory.content.kind === 'authorized'
        ? orchestration.directory.content.snapshot
        : null
  if (!snapshot) {
    if (orchestration.directory.kind === 'error') {
      return (
        <MembersErrorCard
          errorId={orchestration.errorId}
          error={orchestration.error}
          reload={orchestration.reload}
        />
      )
    }
    return null
  }
  const { invites } = snapshot
  return (
    <>
      {orchestration.mayManageInvites && (
        <InviteMemberPanel
          busy={orchestration.busy}
          inviteRole={orchestration.inviteRole}
          setInviteRole={orchestration.setInviteRole}
          invitationPreauthorizedEmail={orchestration.invitationPreauthorizedEmail}
          setInvitationPreauthorizedEmail={orchestration.setInvitationPreauthorizedEmail}
          error={orchestration.error}
          errorField={orchestration.errorField}
          errorId={orchestration.errorId}
          clear={orchestration.clear}
          inviteDialogOpen={orchestration.inviteDialogOpen}
          openInviteDialog={orchestration.openInviteDialog}
          closeInviteDialog={orchestration.closeInviteDialog}
          submitInvite={orchestration.submitInvite}
          invites={invites}
          renderedAt={orchestration.renderedAt}
          revokeInvite={orchestration.revokeInvite}
          resendInvite={orchestration.resendInvite}
          roleOptions={orchestration.roleOptions}
        />
      )}
      <MembersDirectorySection
        members={orchestration}
        setActionStatusElement={setActionStatusElement}
      />
      <MemberConfirmations
        memberConfirmation={orchestration.memberConfirmation}
        setMemberConfirmation={orchestration.setMemberConfirmation}
        confirmedMemberAction={orchestration.confirmedMemberAction}
        roleEdit={orchestration.roleEdit}
        setRoleEdit={orchestration.setRoleEdit}
        roleOptions={orchestration.roleOptions}
        busy={orchestration.busy}
        changeRole={orchestration.changeRole}
      />
    </>
  )
}

type MembersOrchestration = Omit<
  ReturnType<typeof useMembersOrchestration>,
  'setActionStatusElement'
>
type MemberTableDependencies = Pick<
  MembersOrchestration,
  | 'myRole'
  | 'busy'
  | 'openMenuFor'
  | 'setOpenMenuFor'
  | 'setRoleEdit'
  | 'chooseMemberAction'
  | 'approveAccess'
  | 'getResourceLinkRequest'
  | 'activeCompanyId'
  | 'resourceCandidates'
  | 'error'
  | 'errorField'
  | 'errorId'
>
type DirectoryDependencies = MemberTableDependencies &
  Pick<MembersOrchestration, 'memberLists' | 'announcedList'>
type MembersDirectoryDependencies = DirectoryDependencies &
  Pick<
    MembersOrchestration,
    'directory' | 'mayManageSignInTracking' | 'changeSignInTracking' | 'reload'
  >

function MembersErrorCard({
  errorId,
  error,
  reload,
}: {
  errorId: string
  error: string | null
  reload(): void
}) {
  return (
    <Card data-testid="members-section">
      <CardHeader>
        <CardTitle>
          <h2>{m.settings_members_heading()}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col items-start gap-3">
        <FieldError id={errorId}>{error}</FieldError>
        <Button type="button" variant="outline" size="sm" onClick={reload}>
          {m.settings_members_retry()}
        </Button>
      </CardContent>
    </Card>
  )
}

function MembersTable({
  rows,
  testId,
  memberActions,
  linkedResourceIds,
}: {
  rows: TeamMember[]
  testId: string
  memberActions: MemberTableDependencies
  /** Every resource linked to a member on any page, so a row offers only unlinked people. */
  linkedResourceIds: ReadonlySet<string>
}) {
  return (
    <div className="overflow-x-auto rounded-md border bg-card">
      <table className="w-full text-sm" data-testid={testId}>
        <thead>
          <tr className="border-b text-left text-xs font-medium text-muted-foreground">
            <th scope="col" className="py-2 px-4 font-medium">
              {m.settings_member_col_name()}
            </th>
            <th scope="col" className="py-2 px-4 font-medium">
              {m.settings_invite_role_label()}
            </th>
            <th scope="col" className="py-2 px-4 font-medium">
              {m.settings_member_col_email()}
            </th>
            <th scope="col" className="py-2 px-4 font-medium">
              {m.settings_member_col_scheduled_person()}
            </th>
            <th scope="col" className="w-auto py-2 px-4 text-right font-medium">
              {m.settings_member_col_actions()}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((member) => (
            <MemberRow
              key={member.userId}
              member={member}
              myRole={memberActions.myRole}
              busy={memberActions.busy}
              openMenuFor={memberActions.openMenuFor}
              setOpenMenuFor={memberActions.setOpenMenuFor}
              setRoleEdit={memberActions.setRoleEdit}
              chooseMemberAction={memberActions.chooseMemberAction}
              approveAccess={memberActions.approveAccess}
              linkedResourceIds={linkedResourceIds}
              resourceCandidates={memberActions.resourceCandidates}
              companyId={memberActions.activeCompanyId}
              resourceLinkRequest={memberActions.getResourceLinkRequest(member)}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Copy for each member list, resolved at render so it follows the active locale.
const MEMBER_LIST_COPY = {
  active: {
    heading: () => m.settings_members_heading(),
    searchLabel: () => m.settings_members_search_label(),
    noMatches: (query: string) => m.settings_members_no_matches({ query }),
    pages: () => m.settings_members_pages_active(),
    tableTestId: 'members-table',
  },
  suspended: {
    heading: () => m.settings_members_suspended_heading(),
    searchLabel: () => m.settings_members_suspended_search_label(),
    noMatches: (query: string) => m.settings_members_suspended_no_matches({ query }),
    pages: () => m.settings_members_pages_suspended(),
    tableTestId: 'suspended-members-table',
  },
} satisfies Record<MembershipStatus, unknown>

// Describes the list last paged or searched for the results status region. Empty while the
// previous page stays on screen, so the same text is announced again once it lands.
function describeMemberResults(list: MemberListState): string {
  const page = list.data?.page
  if (!page || list.showingPreviousPage) return ''
  const { search } = list.query
  if (search !== '' && page.total === 0) return MEMBER_LIST_COPY[list.status].noMatches(search)
  if (page.total === 0) return ''
  return m.pagination_showing_range({
    ...resolvePageRange(page.currentPage, page.total, page.perPage),
    total: page.total,
  })
}

interface MemberListProps {
  list: MemberListState
  /** Reads the team and both lists again, as Retry does. */
  reload(): void
  memberActions: MemberTableDependencies
  linkedResourceIds: ReadonlySet<string>
  busy: boolean
  testId: string
  /** Status and error lines shown between the heading and the rows. */
  children?: ReactNode
}

function MemberListContent({
  list,
  reload,
  memberActions,
  linkedResourceIds,
  clearSearch,
}: Pick<MemberListProps, 'list' | 'reload' | 'memberActions' | 'linkedResourceIds'> & {
  clearSearch(): void
}) {
  return (
    <>
      {/* A failed read keeps the rows it last read, as the Team read does. */}
      {list.error !== null && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-destructive">{list.error}</p>
          <Button type="button" variant="outline" size="sm" onClick={reload}>
            {m.settings_members_retry()}
          </Button>
        </div>
      )}
      <MemberRows
        list={list}
        memberActions={memberActions}
        linkedResourceIds={linkedResourceIds}
        clearSearch={clearSearch}
      />
    </>
  )
}

function MemberRows({
  list,
  memberActions,
  linkedResourceIds,
  clearSearch,
}: Pick<MemberListProps, 'list' | 'memberActions' | 'linkedResourceIds'> & {
  clearSearch(): void
}) {
  const copy = MEMBER_LIST_COPY[list.status]
  const page = list.data?.page
  if (!page) return null
  // Totals from the previous search say nothing yet about this one.
  const settled = !list.showingPreviousPage
  const { search } = list.query
  if (settled && search !== '' && page.total === 0) {
    return <ListSearchNoMatches onClear={clearSearch}>{copy.noMatches(search)}</ListSearchNoMatches>
  }
  if (settled && page.total === 0) {
    return list.status === 'active' ? (
      <p className="py-2 text-sm text-muted-foreground">{m.settings_members_empty()}</p>
    ) : null
  }
  const rows = list.data?.members ?? []
  if (rows.length === 0) return null
  return (
    <>
      <MembersTable
        rows={rows}
        testId={copy.tableTestId}
        memberActions={memberActions}
        linkedResourceIds={linkedResourceIds}
      />
      <ListPagination
        currentPage={page.currentPage}
        total={page.total}
        pageSize={page.perPage}
        onPageChange={list.setPage}
        label={copy.pages()}
      />
    </>
  )
}

/** One member list: its heading and own search, then its rows and page footer. */
function MemberList({ busy, testId, children, ...content }: MemberListProps) {
  const searchRef = useRef<HTMLInputElement>(null)
  const { list } = content
  const copy = MEMBER_LIST_COPY[list.status]
  return (
    <section data-testid={testId} aria-busy={busy} className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{copy.heading()}</h2>
        <ListSearchInput
          value={list.searchInput}
          onValueChange={list.setSearchInput}
          label={copy.searchLabel()}
          placeholder={m.settings_members_search_placeholder()}
          inputRef={searchRef}
        />
      </header>
      <div className="flex flex-col gap-4">
        {children}
        <MemberListContent
          {...content}
          clearSearch={() => {
            list.clearSearch()
            searchRef.current?.focus()
          }}
        />
      </div>
    </section>
  )
}

// Whether something `shown` now stays shown: while `pending`, it keeps showing if it showed when
// the last read settled.
function useShownUntilSettled(shown: boolean, pending: boolean): boolean {
  const [settledShown, setSettledShown] = useState(shown)
  if (!pending && settledShown !== shown) setSettledShown(shown)
  return shown || (pending && settledShown)
}

function MembersDirectorySection({
  members,
  setActionStatusElement,
}: {
  members: MembersDirectoryDependencies
  setActionStatusElement(element: HTMLParagraphElement | null): void
}) {
  const snapshot =
    members.directory.kind === 'ready'
      ? members.directory.snapshot
      : members.directory.kind === 'error' && members.directory.content.kind === 'authorized'
        ? members.directory.content.snapshot
        : null
  const { active, suspended } = members.memberLists
  // The suspended list stays while it has members, a search or a failed read, so clearing a search
  // never removes the field that holds focus. While a read is pending the total shown is the
  // previous query's, so the list keeps whether it was shown until the read lands.
  const showSuspended = useShownUntilSettled(
    (suspended.data?.page.total ?? 0) > 0 ||
      suspended.query.search !== '' ||
      suspended.searchInput !== '' ||
      suspended.error !== null,
    suspended.showingPreviousPage
  )
  if (!snapshot) return null
  const linkedResourceIds = new Set(snapshot.linkedResourceIds)
  const listProps = (list: MemberListState) => ({
    list,
    reload: members.reload,
    memberActions: members,
    linkedResourceIds,
    busy: members.busy || list.showingPreviousPage,
  })
  return (
    <>
      <MemberList {...listProps(active)} testId="members-section">
        <p
          ref={setActionStatusElement}
          role="status"
          aria-live="polite"
          tabIndex={-1}
          className="sr-only"
        >
          {members.busy ? m.settings_members_updating() : ''}
        </p>
        <ListResultsStatus>
          {describeMemberResults(members.memberLists[members.announcedList])}
        </ListResultsStatus>
        <FieldError id={members.errorId}>
          {members.errorField === null ? members.error : null}
        </FieldError>
        {members.directory.kind === 'error' && (
          <div>
            <Button type="button" variant="outline" size="sm" onClick={members.reload}>
              {m.settings_members_retry()}
            </Button>
          </div>
        )}
      </MemberList>
      {showSuspended && <MemberList {...listProps(suspended)} testId="suspended-members-section" />}
    </>
  )
}
