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
import { isDefaultMemberQuery } from './teamMemberQuery'
import { ListResultsStatus } from '@/components/common/ListResultsStatus'
import { ListSearchInput, ListSearchNoMatches } from '@/components/common/ListSearch'
import { resolvePageRange } from '@/components/common/listPagination'
import { InviteMemberPanel } from './InviteMemberPanel'
import { MemberConfirmations } from './MemberConfirmations'
import { MemberRow } from './MemberRow'
import { useMembersOrchestration } from './useMembersOrchestration'
import type { MemberPage, TeamMember } from '@/account/teamAccessApi'
import type { MemberListControls } from './teamMemberQuery'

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
          showAll={
            isDefaultMemberQuery(orchestration.memberQuery.query)
              ? null
              : orchestration.memberQuery.showAll
          }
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
  Pick<MembersOrchestration, 'activeMembers' | 'suspendedMembers' | 'memberQuery'>
type MembersDirectoryDependencies = DirectoryDependencies &
  Pick<
    MembersOrchestration,
    | 'directory'
    | 'mayManageSignInTracking'
    | 'changeSignInTracking'
    | 'reload'
    | 'showingPreviousPage'
  >

function MembersErrorCard({
  errorId,
  error,
  reload,
  showAll,
}: {
  errorId: string
  error: string | null
  reload(): void
  /** Leaves a failing page or search for the first page of every member, when one is shown. */
  showAll: (() => void) | null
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
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={reload}>
            {m.settings_members_retry()}
          </Button>
          {showAll && (
            <Button type="button" variant="outline" size="sm" onClick={showAll}>
              {m.settings_members_show_all()}
            </Button>
          )}
        </div>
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
function describeMemberResults(
  status: MembershipStatus,
  page: MemberPage,
  input: { search: string; showingPreviousPage: boolean }
): string {
  if (input.showingPreviousPage) return ''
  if (input.search !== '' && page.total === 0) {
    return MEMBER_LIST_COPY[status].noMatches(input.search)
  }
  if (page.total === 0) return ''
  return m.pagination_showing_range({
    ...resolvePageRange(page.currentPage, page.total, page.perPage),
    total: page.total,
  })
}

interface MemberListProps {
  status: MembershipStatus
  rows: TeamMember[]
  page: MemberPage
  list: MemberListControls
  memberActions: MemberTableDependencies
  linkedResourceIds: ReadonlySet<string>
  /** Whether the rows are still the previous page or search while the requested one loads. */
  showingPreviousPage: boolean
  busy: boolean
  testId: string
  /** Status and error lines shown between the heading and the rows. */
  children?: ReactNode
}

function MemberListContent({
  status,
  rows,
  page,
  list,
  memberActions,
  linkedResourceIds,
  showingPreviousPage,
  clearSearch,
}: Omit<MemberListProps, 'busy' | 'testId' | 'children'> & { clearSearch(): void }) {
  const copy = MEMBER_LIST_COPY[status]
  // Totals from the previous search say nothing yet about this one.
  const settled = !showingPreviousPage
  const search = list.query.search
  if (settled && search !== '' && page.total === 0) {
    return <ListSearchNoMatches onClear={clearSearch}>{copy.noMatches(search)}</ListSearchNoMatches>
  }
  if (settled && page.total === 0) {
    return status === 'active' ? (
      <p className="py-2 text-sm text-muted-foreground">{m.settings_members_empty()}</p>
    ) : null
  }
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
        kind="total"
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
  const { status, list } = content
  const copy = MEMBER_LIST_COPY[status]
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
  const { lists, changedList: announcedList } = members.memberQuery
  // The suspended list stays while it has members or a search, so clearing a search never removes
  // the field that holds focus. While a read is pending the totals shown are the previous query's,
  // so the list keeps whether it was shown until the read lands.
  const suspended = lists.suspended
  const showSuspended = useShownUntilSettled(
    (snapshot?.memberPages.suspended.total ?? 0) > 0 ||
      suspended.query.search !== '' ||
      suspended.searchInput !== '',
    members.showingPreviousPage
  )
  if (!snapshot) return null
  const pages = snapshot.memberPages
  const linkedResourceIds = new Set(snapshot.linkedResourceIds)
  const listProps = (status: MembershipStatus) => ({
    status,
    page: pages[status],
    list: lists[status],
    memberActions: members,
    linkedResourceIds,
    showingPreviousPage: members.showingPreviousPage,
    busy: members.busy || members.showingPreviousPage,
  })
  return (
    <>
      <MemberList
        {...listProps('active')}
        rows={members.activeMembers ?? []}
        testId="members-section"
      >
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
          {describeMemberResults(announcedList, pages[announcedList], {
            search: lists[announcedList].query.search,
            showingPreviousPage: members.showingPreviousPage,
          })}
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
      {showSuspended && (
        <MemberList
          {...listProps('suspended')}
          rows={members.suspendedMembers}
          testId="suspended-members-section"
        />
      )}
    </>
  )
}
