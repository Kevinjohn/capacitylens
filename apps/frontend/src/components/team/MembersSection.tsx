import { useRef, useState } from 'react'
import { useAuth } from '@/auth/authContext'
import { m } from '@/i18n'
import { useStore } from '@/store/useStore'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { ListPagination } from '@/components/common/ListPagination'
import { isDefaultMemberQuery } from './teamMemberQuery'
import { ListResultsStatus } from '@/components/common/ListResultsStatus'
import { ListSearchInput, ListSearchNoMatches } from '@/components/common/ListSearch'
import { resolvePageRange } from '@/components/common/listPagination'
import { InviteMemberPanel } from './InviteMemberPanel'
import { MemberConfirmations } from './MemberConfirmations'
import { MemberRow } from './MemberRow'
import { useMembersOrchestration } from './useMembersOrchestration'
import type { TeamMember, TeamSnapshot } from '@/account/teamAccessApi'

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
  Pick<
    MembersOrchestration,
    'activeMembers' | 'inactiveMembers' | 'inactiveOpen' | 'setInactiveOpen' | 'memberQuery'
  >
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

type MemberPageSection = 'active' | 'inactive'

// Describes the section last paged, or what a search found, for the results status region. Empty
// while the previous page stays on screen, so the same text is announced again once it lands.
function describeMemberResults(
  pages: TeamSnapshot['memberPages'],
  input: { search: string; section: MemberPageSection; showingPreviousPage: boolean }
): string {
  if (input.showingPreviousPage) return ''
  const { active, inactive } = pages
  if (input.search !== '' && active.total === 0) {
    return inactive.total === 0
      ? m.settings_members_no_matches({ query: input.search })
      : m.settings_members_no_active_matches({ query: input.search })
  }
  const page = input.section === 'inactive' ? inactive : active
  if (page.total === 0) return ''
  return m.pagination_showing_range({
    ...resolvePageRange(page.currentPage, page.total, page.perPage),
    total: page.total,
  })
}

function MemberDirectory({
  directory,
  snapshot,
  showingPreviousPage,
  clearSearch,
}: {
  directory: DirectoryDependencies
  snapshot: Pick<TeamSnapshot, 'memberPages' | 'linkedResourceIds'>
  /** Whether the rows are still the previous page or search while the requested one loads. */
  showingPreviousPage: boolean
  /** Clears the search and returns focus to its field. */
  clearSearch(): void
}) {
  const { active, inactive } = snapshot.memberPages
  const { query, setActivePage, setInactivePage } = directory.memberQuery
  const [pagedSection, setPagedSection] = useState<MemberPageSection>('active')
  const linkedResourceIds = new Set(snapshot.linkedResourceIds)
  // Totals from the previous search say nothing yet about this one.
  const settled = !showingPreviousPage
  let activeContent = null
  if (settled && query.search !== '' && active.total === 0) {
    activeContent = (
      <ListSearchNoMatches onClear={clearSearch}>
        {inactive.total === 0
          ? m.settings_members_no_matches({ query: query.search })
          : m.settings_members_no_active_matches({ query: query.search })}
      </ListSearchNoMatches>
    )
  } else if (settled && active.total === 0 && inactive.total === 0) {
    activeContent = (
      <p className="py-2 text-sm text-muted-foreground">{m.settings_members_empty()}</p>
    )
  } else if (directory.activeMembers && directory.activeMembers.length > 0) {
    activeContent = (
      <>
        <MembersTable
          rows={directory.activeMembers}
          testId="members-table"
          memberActions={directory}
          linkedResourceIds={linkedResourceIds}
        />
        <ListPagination
          kind="total"
          currentPage={active.currentPage}
          total={active.total}
          pageSize={active.perPage}
          onPageChange={(page) => {
            setPagedSection('active')
            setActivePage(page)
          }}
          label={m.settings_members_pages_active()}
        />
      </>
    )
  }
  let disclosureIcon = <ChevronRight data-icon="inline-start" />
  if (directory.inactiveOpen) disclosureIcon = <ChevronDown data-icon="inline-start" />
  return (
    <>
      <ListResultsStatus>
        {describeMemberResults(snapshot.memberPages, {
          search: query.search,
          section: query.search === '' ? pagedSection : 'active',
          showingPreviousPage,
        })}
      </ListResultsStatus>
      {activeContent}
      {inactive.total > 0 && (
        <section className="flex flex-col gap-2">
          <button
            type="button"
            className="inline-flex items-center gap-1 self-start text-sm font-medium text-brand underline-offset-2 hover:underline"
            aria-expanded={directory.inactiveOpen}
            aria-controls="members-inactive"
            data-testid="members-inactive-toggle"
            onClick={() => directory.setInactiveOpen((open) => !open)}
          >
            {disclosureIcon}
            {m.settings_members_inactive_group({ count: inactive.total })}
          </button>
          {directory.inactiveOpen && (
            <div id="members-inactive" className="flex flex-col gap-2">
              <MembersTable
                rows={directory.inactiveMembers}
                testId="members-inactive-table"
                memberActions={directory}
                linkedResourceIds={linkedResourceIds}
              />
              <ListPagination
                kind="total"
                currentPage={inactive.currentPage}
                total={inactive.total}
                pageSize={inactive.perPage}
                onPageChange={(page) => {
                  setPagedSection('inactive')
                  setInactivePage(page)
                }}
                label={m.settings_members_pages_inactive()}
              />
            </div>
          )}
        </section>
      )}
    </>
  )
}

function MembersDirectorySection({
  members,
  setActionStatusElement,
}: {
  members: MembersDirectoryDependencies
  setActionStatusElement(element: HTMLParagraphElement | null): void
}) {
  const searchRef = useRef<HTMLInputElement>(null)
  const snapshot =
    members.directory.kind === 'ready'
      ? members.directory.snapshot
      : members.directory.kind === 'error' && members.directory.content.kind === 'authorized'
        ? members.directory.content.snapshot
        : null
  if (!snapshot) return null
  const { memberQuery } = members
  const clearSearch = () => {
    memberQuery.clearSearch()
    searchRef.current?.focus()
  }
  return (
    <section
      data-testid="members-section"
      aria-busy={members.busy || members.showingPreviousPage}
      className="flex flex-col gap-4"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{m.settings_members_heading()}</h2>
        <ListSearchInput
          value={memberQuery.searchInput}
          onValueChange={memberQuery.setSearchInput}
          label={m.settings_members_search_label()}
          placeholder={m.settings_members_search_placeholder()}
          inputRef={searchRef}
        />
      </header>
      <div className="flex flex-col gap-4">
        <p
          ref={setActionStatusElement}
          role="status"
          aria-live="polite"
          tabIndex={-1}
          className="sr-only"
        >
          {members.busy ? m.settings_members_updating() : ''}
        </p>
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
        <MemberDirectory
          directory={members}
          snapshot={snapshot}
          showingPreviousPage={members.showingPreviousPage}
          clearSearch={clearSearch}
        />
      </div>
    </section>
  )
}
