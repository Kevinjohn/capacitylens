import { useRef } from 'react'
import { m } from '@/i18n'
import { APP_NAME } from '@capacitylens/shared/brand'
import type { InvitationRole } from '@capacitylens/shared/account/types'
import type { Role } from '@capacitylens/shared/domain/access'
import type { TeamInvitation } from '@/account/teamAccessApi'
import { formatInviteExpiryDate } from '@/components/invitations/inviteExpiry'
import { resolveRoleLabel, resolveRoleSummary } from '@/lib/accessCopy'
import { FormDialog, SelectField, TextField } from '@/components/common/ui'
import { ListPagination } from '@/components/common/ListPagination'
import { ListResultsStatus } from '@/components/common/ListResultsStatus'
import { ListSearchInput, ListSearchNoMatches } from '@/components/common/ListSearch'
import { resolvePageRange } from '@/components/common/listPaginationModel'
import { Button } from '@/components/ui/button'
import { FieldError, FieldSet } from '@/components/ui/field'
import type { InvitationListState } from './useInvitationList'
import { useShownUntilSettled } from './useShownUntilSettled'

type InviteMemberPanelProps = {
  busy: boolean
  inviteRole: InvitationRole
  setInviteRole(role: InvitationRole): void
  invitationPreauthorizedEmail: string
  setInvitationPreauthorizedEmail(value: string): void
  error: string | null
  errorField: string | null
  errorId: string
  clear(): void
  inviteDialogOpen: boolean
  openInviteDialog(): void
  closeInviteDialog(): void
  submitInvite(): Promise<void>
  /** The open invitations: the page shown, its search and its controls. */
  invitations: InvitationListState
  renderedAt: number
  revokeInvite(id: string): Promise<void>
  resendInvite(invitation: TeamInvitation): Promise<void>
  roleOptions: { value: Role; label: string }[]
}

/** Emails an account invitation with a permitted role, and lists the pending ones. */
export function InviteMemberPanel(props: InviteMemberPanelProps) {
  return (
    <section
      data-testid="invites-section"
      aria-busy={props.busy || props.invitations.showingPreviousPage}
      className="flex flex-col gap-4"
    >
      <InviteHeader onOpen={props.openInviteDialog} />
      {props.inviteDialogOpen && (
        <FormDialog
          title={m.settings_invite_heading()}
          description={m.settings_invite_intro({ app: APP_NAME })}
          onClose={props.closeInviteDialog}
          onSubmit={() => void props.submitInvite()}
          footer={
            <>
              <Button type="button" variant="outline" size="sm" onClick={props.closeInviteDialog}>
                {m.form_cancel()}
              </Button>
              <Button type="submit" size="sm" data-testid="invite-submit" disabled={props.busy}>
                {m.settings_invite_submit()}
              </Button>
            </>
          }
        >
          <InviteForm {...props} />
        </FormDialog>
      )}
      {!props.inviteDialogOpen && props.errorField === 'invite' && (
        <FieldError id={props.errorId} role="alert">
          {props.error}
        </FieldError>
      )}
      <ListResultsStatus>{describeInvitationResults(props.invitations)}</ListResultsStatus>
      <OutstandingInvites {...props} />
    </section>
  )
}

function InviteHeader({ onOpen }: { onOpen: () => void }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold">{m.settings_invite_heading()}</h2>
      </div>
      <Button type="button" data-testid="invite-open" onClick={onOpen}>
        {m.settings_invite_open()}
      </Button>
    </header>
  )
}

function InviteForm(
  props: Pick<
    InviteMemberPanelProps,
    | 'busy'
    | 'inviteRole'
    | 'setInviteRole'
    | 'invitationPreauthorizedEmail'
    | 'setInvitationPreauthorizedEmail'
    | 'error'
    | 'errorField'
    | 'errorId'
    | 'clear'
    | 'roleOptions'
  >
) {
  const { busy, inviteRole, setInviteRole, error, errorField, errorId, clear } = props
  return (
    <FieldSet className="gap-3">
      <SelectField
        label={m.settings_invite_role_label()}
        ariaLabel={m.settings_invite_role_aria()}
        value={inviteRole}
        onChange={(value) => setInviteRole(value as InvitationRole)}
        disabled={busy}
        options={props.roleOptions}
        layout="label-control"
        testId="invite-role"
      />
      <div className="sm:grid sm:grid-cols-[minmax(0,1fr)_minmax(0,3fr)] sm:gap-3">
        <p
          className="text-xs text-muted-foreground sm:col-start-2"
          data-testid="invite-role-summary"
          aria-live="polite"
        >
          {resolveRoleSummary(inviteRole)}
        </p>
      </div>
      <TextField
        label={m.settings_invite_preauth_label()}
        ariaLabel={m.settings_invite_preauth_aria()}
        type="email"
        value={props.invitationPreauthorizedEmail}
        onChange={(next) => {
          props.setInvitationPreauthorizedEmail(next)
          if (errorField === 'invite') clear()
        }}
        disabled={busy}
        invalid={errorField === 'invite'}
        layout="label-control"
        required
        describedById={errorId}
        placeholder={m.settings_invite_preauth_placeholder()}
        testId="invite-preauth"
      />
      <FieldError id={errorId}>{errorField === 'invite' ? error : null}</FieldError>
    </FieldSet>
  )
}

function resolveInvitationStatus(invitation: TeamInvitation, expired: boolean): string {
  if (expired) return m.settings_invite_suffix_expired()
  // Invite validity spans several days, so keep this compact row date-only while rendering the
  // date on the viewer's local calendar rather than slicing UTC.
  return m.settings_invite_suffix_expires({ date: formatInviteExpiryDate(invitation.expiresAt) })
}

// Describes the page shown, or a search that matched nothing, for the results status region.
// Empty while the previous page stays on screen, so the same text is announced again once it lands.
function describeInvitationResults(list: InvitationListState): string {
  const page = list.data?.page
  if (!page || list.showingPreviousPage) return ''
  const { search } = list.query
  if (search !== '' && page.total === 0) return m.settings_invites_no_matches({ query: search })
  if (page.total === 0) return ''
  return m.pagination_showing_range({
    ...resolvePageRange(page.currentPage, page.total, page.perPage),
    total: page.total,
  })
}

type OutstandingInvitesProps = Pick<
  InviteMemberPanelProps,
  'invitations' | 'renderedAt' | 'busy' | 'revokeInvite' | 'resendInvite'
>

/**
 * The open invitations with their own search and page footer. Hidden while there are none and no
 * search, so clearing a search never removes the field that holds focus.
 */
function OutstandingInvites(props: OutstandingInvitesProps) {
  const searchRef = useRef<HTMLInputElement>(null)
  const list = props.invitations
  // While a read is pending the total shown is the previous query's, so the list keeps whether it
  // was shown until the read lands.
  const shown = useShownUntilSettled(
    (list.data?.page.total ?? 0) > 0 ||
      list.query.search !== '' ||
      list.searchInput !== '' ||
      list.error !== null,
    list.showingPreviousPage
  )
  if (!shown) return null
  return (
    <section data-testid="outstanding-invites" className="flex flex-col gap-2">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">
          {m.settings_invites_outstanding_heading()}
        </h3>
        <ListSearchInput
          value={list.searchInput}
          onValueChange={list.setSearchInput}
          label={m.settings_invites_search_label()}
          placeholder={m.settings_invites_search_placeholder()}
          inputRef={searchRef}
        />
      </header>
      {/* A failed read keeps the rows it last read. */}
      {list.error !== null && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-destructive">{list.error}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void list.reload()}>
            {m.settings_members_retry()}
          </Button>
        </div>
      )}
      <InvitationRows
        {...props}
        clearSearch={() => {
          list.clearSearch()
          searchRef.current?.focus()
        }}
      />
    </section>
  )
}

function InvitationRows({
  invitations: list,
  renderedAt,
  busy,
  revokeInvite,
  resendInvite,
  clearSearch,
}: OutstandingInvitesProps & { clearSearch(): void }) {
  const page = list.data?.page
  if (!page) return null
  const { search } = list.query
  // Totals from the previous search say nothing yet about this one.
  if (!list.showingPreviousPage && search !== '' && page.total === 0) {
    return (
      <ListSearchNoMatches onClear={clearSearch}>
        {m.settings_invites_no_matches({ query: search })}
      </ListSearchNoMatches>
    )
  }
  const rows = list.data?.invitations ?? []
  if (rows.length === 0) return null
  return (
    <>
      <div className="overflow-x-auto rounded-md border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left text-xs font-medium text-muted-foreground">
              <th scope="col" className="py-2 px-4 font-medium">
                {m.settings_member_col_email()}
              </th>
              <th scope="col" className="py-2 px-4 font-medium">
                {m.settings_invite_role_label()}
              </th>
              <th scope="col" className="py-2 px-4 text-right font-medium">
                {m.settings_member_col_actions()}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((invitation) => {
              const expired = Date.parse(invitation.expiresAt) <= renderedAt
              return (
                <tr
                  key={invitation.id}
                  className="border-b last:border-b-0"
                  data-testid="invite-row"
                >
                  <td className="max-w-52 py-2 px-4 text-xs text-muted-foreground">
                    <span className="block truncate" title={invitation.preauthEmail}>
                      {invitation.preauthEmail}
                    </span>
                    <span className="block">
                      {resolveInvitationStatus(invitation, expired).replace(/^\s*·\s*/, '')}
                    </span>
                  </td>
                  <td className="py-2 px-4">{resolveRoleLabel(invitation.role)}</td>
                  <td className="py-2 px-4 text-right">
                    {/* An expired invitation can only be replaced by a new one, so it offers no action. */}
                    {!expired && (
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          data-testid="invite-resend"
                          aria-label={m.settings_invite_resend_aria({
                            email: invitation.preauthEmail,
                          })}
                          disabled={busy}
                          onClick={() => void resendInvite(invitation)}
                        >
                          {m.settings_invite_resend()}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          data-testid="invite-revoke"
                          disabled={busy}
                          onClick={() => void revokeInvite(invitation.id)}
                        >
                          {m.settings_invite_revoke()}
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <ListPagination
        currentPage={page.currentPage}
        total={page.total}
        pageSize={page.perPage}
        onPageChange={list.setPage}
        label={m.settings_invites_pages()}
      />
    </>
  )
}
