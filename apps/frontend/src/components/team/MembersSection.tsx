import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { Plus } from 'lucide-react'
import type { MembershipStatus } from '@capacitylens/shared/account/types'
import { useAuth } from '@/auth/authContext'
import { m } from '@/i18n'
import { useStore } from '@/store/useStore'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { ListPagination } from '@/components/common/ListPagination'
import { ListResultsStatus } from '@/components/common/ListResultsStatus'
import { ListSearchInput, ListSearchNoMatches } from '@/components/common/ListSearch'
import { SectionNav } from '@/components/common/SectionNav'
import { resolvePageRange } from '@/components/common/listPaginationModel'
import { InviteMemberPanel } from './InviteMemberPanel'
import { MemberConfirmations } from './MemberConfirmations'
import { MemberRow } from './MemberRow'
import { TeamSection } from './TeamSection'
import { TeamTable } from './TeamTable'
import { useMembersOrchestration } from './useMembersOrchestration'
import type { TeamMember } from '@/account/teamAccessTypes'
import type { MemberListState } from './useMemberList'

// Member controls require an authoritative Owner/Admin directory read, while server authorization remains independent. Fresh invitation secrets are displayed once and never read back.

interface MemberPanelVisibility {
  showMembers?: boolean
  showInvitations?: boolean
}

/** Shows member administration only after the members read authorizes the authenticated user. Ordinary controls exclude ownership changes, which use the transfer ceremony. */
export function MembersSection({
  showMembers = true,
  showInvitations = true,
}: MemberPanelVisibility) {
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const { user } = useAuth()
  const masqueradeToken = useStore((state) =>
    state.masquerade.kind === 'active' ? state.masquerade.state.token : null
  )
  const scope = JSON.stringify([user?.id ?? null, activeCompanyId, masqueradeToken])
  return (
    <CompanyMembersSection
      key={scope}
      activeCompanyId={activeCompanyId}
      showMembers={showMembers}
      showInvitations={showInvitations}
    />
  )
}

// Member intent belongs to one user, company and projection lifetime.
function CompanyMembersSection({
  activeCompanyId,
  showMembers,
  showInvitations,
}: {
  activeCompanyId: string | null
  showMembers: boolean
  showInvitations: boolean
}) {
  const orchestration = useMembersOrchestration(activeCompanyId)
  const actionStatusRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (orchestration.busy) actionStatusRef.current?.focus()
  }, [orchestration.busy])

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
    if (orchestration.directory.kind === 'error' && (showMembers || showInvitations)) {
      return (
        <MembersErrorSection
          errorId={orchestration.errorId}
          error={orchestration.error}
          reload={orchestration.reload}
        />
      )
    }
    return null
  }
  const actionError =
    orchestration.errorField === null ||
    (orchestration.mayManageInvites &&
      !orchestration.inviteDialogOpen &&
      (orchestration.errorField === 'invite' || orchestration.errorField === 'invite-form'))
      ? orchestration.error
      : null
  const feedback = actionError && <FieldError id={orchestration.errorId}>{actionError}</FieldError>
  return (
    <>
      <p ref={actionStatusRef} role="status" aria-live="polite" tabIndex={-1} className="sr-only">
        {orchestration.busy ? m.settings_members_updating() : ''}
      </p>
      {!showMembers && !showInvitations && feedback && (
        <div className="px-4 pt-3 sm:px-5">{feedback}</div>
      )}
      <div hidden={!showMembers}>
        <MembersDirectorySection
          members={orchestration}
          actionStatusRef={actionStatusRef}
          visible={showMembers}
          showInviteAction={showMembers && orchestration.mayManageInvites}
          feedback={showMembers ? feedback : null}
          linkedResourceIds={new Set(snapshot.linkedResourceIds)}
        />
      </div>
      {orchestration.mayManageInvites && (
        <div hidden={!showInvitations}>
          <InviteMemberPanel
            openInviteDialog={showMembers ? undefined : orchestration.openInviteDialog}
            feedback={!showMembers && showInvitations ? feedback : null}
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
            closeInviteDialog={orchestration.closeInviteDialog}
            submitInvite={orchestration.submitInvite}
            issuedInviteLink={orchestration.issuedInviteLink}
            clearIssuedInviteLink={orchestration.clearIssuedInviteLink}
            invitations={orchestration.invitationList}
            renderedAt={orchestration.renderedAt}
            revokeInvite={orchestration.revokeInvite}
            resendInvite={orchestration.resendInvite}
            roleOptions={orchestration.roleOptions}
          />
        </div>
      )}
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

type MembersOrchestration = ReturnType<typeof useMembersOrchestration>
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
type MembersDirectoryDependencies = MemberTableDependencies &
  Pick<
    MembersOrchestration,
    'directory' | 'memberLists' | 'mayManageInvites' | 'openInviteDialog' | 'reload'
  >

function MembersErrorSection({
  errorId,
  error,
  reload,
}: {
  errorId: string
  error: string | null
  reload(): void
}) {
  return (
    <TeamSection title={m.settings_members_heading()} testId="members-section" focusableHeading>
      <div className="flex flex-col items-start gap-3">
        <FieldError id={errorId}>{error}</FieldError>
        <Button type="button" variant="outline" size="sm" onClick={reload}>
          {m.settings_members_retry()}
        </Button>
      </div>
    </TeamSection>
  )
}

function MembersTable({
  title,
  rows,
  testId,
  memberActions,
  linkedResourceIds,
}: {
  title: string
  rows: TeamMember[]
  testId: string
  memberActions: MemberTableDependencies
  /** Every resource linked to a member on any page, so a row offers only unlinked people. */
  linkedResourceIds: ReadonlySet<string>
}) {
  return (
    <TeamTable
      title={title}
      testId={testId}
      columns={[
        m.settings_member_col_name(),
        m.settings_invite_role_label(),
        m.settings_member_col_email(),
        m.settings_member_col_scheduled_person(),
        m.settings_member_col_actions(),
      ]}
    >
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
    </TeamTable>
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

// Describes the visible list for the results status region. Empty while the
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

function MemberRows({
  list,
  memberActions,
  linkedResourceIds,
  clearSearch,
}: {
  list: MemberListState
  memberActions: MemberTableDependencies
  linkedResourceIds: ReadonlySet<string>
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
        title={copy.heading()}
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

function MembersDirectorySection({
  members,
  actionStatusRef,
  visible,
  showInviteAction,
  feedback,
  linkedResourceIds,
}: {
  members: MembersDirectoryDependencies
  actionStatusRef: RefObject<HTMLParagraphElement | null>
  visible: boolean
  showInviteAction: boolean
  feedback: ReactNode
  linkedResourceIds: ReadonlySet<string>
}) {
  const { active, suspended } = members.memberLists
  const [selected, setSelected] = useState<MembershipStatus>('active')
  const searchRef = useRef<HTMLInputElement>(null)
  const previousStatus = useRef<MembershipStatus>('active')
  // Keep the switch available when a search narrows the suspended list or a failed read needs retry.
  const hasSuspended =
    (suspended.data?.page.total ?? 0) > 0 ||
    suspended.query.search !== '' ||
    suspended.searchInput !== '' ||
    suspended.error !== null
  const [settledSuspended, setSettledSuspended] = useState(hasSuspended)
  if (!suspended.showingPreviousPage && settledSuspended !== hasSuspended) {
    setSettledSuspended(hasSuspended)
  }
  const showSuspended = hasSuspended || (suspended.showingPreviousPage && settledSuspended)
  // When the suspended list becomes unavailable, return the directory to Active.
  if (!showSuspended && selected === 'suspended') setSelected('active')
  const list = showSuspended ? members.memberLists[selected] : active
  const status = list.status
  useLayoutEffect(() => {
    const suspendedWasSelected = previousStatus.current === 'suspended'
    previousStatus.current = status
    if (
      !showSuspended &&
      suspendedWasSelected &&
      visible &&
      actionStatusRef.current === document.activeElement
    ) {
      searchRef.current?.focus()
    }
  }, [actionStatusRef, showSuspended, status, visible])
  const copy = MEMBER_LIST_COPY[list.status]
  return (
    <TeamSection
      title={m.settings_members_heading()}
      testId="members-section"
      focusableHeading
      busy={members.busy || list.showingPreviousPage}
      actions={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <ListSearchInput
            key={list.status}
            value={list.searchInput}
            onValueChange={list.setSearchInput}
            label={copy.searchLabel()}
            placeholder={m.settings_members_search_placeholder()}
            inputRef={searchRef}
            className="max-w-none sm:w-56"
          />
          {showInviteAction && (
            <Button
              type="button"
              size="sm"
              data-testid="invite-open"
              onClick={members.openInviteDialog}
            >
              <Plus aria-hidden="true" />
              {m.settings_invite_open()}
            </Button>
          )}
        </div>
      }
    >
      <SectionNav
        label={m.settings_members_status_filter()}
        value={list.status}
        options={
          showSuspended
            ? [
                { value: 'active', label: m.settings_members_show_active() },
                { value: 'suspended', label: m.settings_members_show_suspended() },
              ]
            : []
        }
        onChange={setSelected}
      >
        <ListResultsStatus>{describeMemberResults(list)}</ListResultsStatus>
        {feedback}
        {list.error !== null && <p className="text-sm text-destructive">{list.error}</p>}
        {(members.directory.kind === 'error' || list.error !== null) && (
          <div>
            <Button type="button" variant="outline" size="sm" onClick={members.reload}>
              {m.settings_members_retry()}
            </Button>
          </div>
        )}
        <MemberRows
          list={list}
          memberActions={members}
          linkedResourceIds={linkedResourceIds}
          clearSearch={() => {
            list.clearSearch()
            searchRef.current?.focus()
          }}
        />
      </SectionNav>
    </TeamSection>
  )
}
