import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Check, Copy, Plus } from 'lucide-react'
import { m } from '@/i18n'
import { APP_NAME } from '@capacitylens/shared/brand'
import type { InvitationRole } from '@capacitylens/shared/account/types'
import type { Role } from '@capacitylens/shared/domain/access'
import type { TeamInvitation } from '@/account/teamAccessTypes'
import { formatInviteExpiryDate } from '@/components/invitations/inviteExpiry'
import { resolveRoleLabel, resolveRoleSummary } from '@/lib/accessCopy'
import { FormDialog, SelectField, TextField } from '@/components/common/ui'
import { ListPagination } from '@/components/common/ListPagination'
import { ListResultsStatus } from '@/components/common/ListResultsStatus'
import { ListSearchInput, ListSearchNoMatches } from '@/components/common/ListSearch'
import { resolvePageRange } from '@/components/common/listPaginationModel'
import { Button } from '@/components/ui/button'
import { FieldError, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { IssuedInviteLink } from './useMemberInvites'
import type { InvitationListState } from './useInvitationList'
import { TeamSection } from './TeamSection'
import { TeamTable } from './TeamTable'

type InviteMemberPanelProps = {
  openInviteDialog?: (() => void) | undefined
  feedback?: ReactNode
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
  closeInviteDialog(): void
  submitInvite(): Promise<void>
  issuedInviteLink?: IssuedInviteLink | null | undefined
  clearIssuedInviteLink?: (() => void) | undefined
  /** The open invitations: the page shown, its search and its controls. */
  invitations: InvitationListState
  renderedAt: number
  revokeInvite(id: string): Promise<void>
  resendInvite(invitation: TeamInvitation): Promise<void>
  roleOptions: { value: Role; label: string }[]
}

/** Issues an account invitation with a permitted role (email or copyable link) and lists pending ones. */
export function InviteMemberPanel(props: InviteMemberPanelProps) {
  const searchRef = useRef<HTMLInputElement>(null)
  const list = props.invitations
  const loading = list.data === undefined && list.error === null
  // While a read is pending, the total shown still belongs to the previous query.
  const hasOutstanding =
    (list.data?.page.total ?? 0) > 0 ||
    list.query.search !== '' ||
    list.searchInput !== '' ||
    list.error !== null
  const [settledOutstanding, setSettledOutstanding] = useState(hasOutstanding)
  if (!list.showingPreviousPage && settledOutstanding !== hasOutstanding) {
    setSettledOutstanding(hasOutstanding)
  }
  const showOutstanding = hasOutstanding || (list.showingPreviousPage && settledOutstanding)
  return (
    <TeamSection
      title={m.settings_invites_heading()}
      testId="invites-section"
      busy={props.busy || loading || list.showingPreviousPage}
      actions={
        (showOutstanding || props.openInviteDialog) && (
          <div className="flex flex-wrap items-center gap-2">
            {showOutstanding && (
              <ListSearchInput
                value={list.searchInput}
                onValueChange={list.setSearchInput}
                label={m.settings_invites_search_label()}
                placeholder={m.settings_invites_search_placeholder()}
                inputRef={searchRef}
                className="max-w-none sm:w-56"
              />
            )}
            {props.openInviteDialog && (
              <Button
                type="button"
                size="sm"
                data-testid="invite-open"
                onClick={props.openInviteDialog}
              >
                <Plus aria-hidden="true" />
                {m.settings_invite_open()}
              </Button>
            )}
          </div>
        )
      }
    >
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
      {props.issuedInviteLink && props.clearIssuedInviteLink && (
        <InviteLinkDialog
          key={props.issuedInviteLink.id}
          link={props.issuedInviteLink}
          onClose={props.clearIssuedInviteLink}
        />
      )}
      {props.feedback}
      <ListResultsStatus>{describeInvitationResults(list)}</ListResultsStatus>
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          {m.settings_invites_loading()}
        </p>
      )}
      {showOutstanding && (
        <OutstandingInvites
          {...props}
          clearSearch={() => {
            list.clearSearch()
            searchRef.current?.focus()
          }}
        />
      )}
      {!loading && !showOutstanding && (
        <p className="text-sm text-muted-foreground">{m.settings_invites_empty()}</p>
      )}
    </TeamSection>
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
      <FieldError id={errorId}>
        {errorField === 'invite' || errorField === 'invite-form' ? error : null}
      </FieldError>
    </FieldSet>
  )
}

function InviteLinkDialog({ link, onClose }: { link: IssuedInviteLink; onClose(): void }) {
  const [copied, setCopied] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const copyLink = async () => {
    setCopyFailed(false)
    try {
      await navigator.clipboard.writeText(link.url)
      setCopied(true)
    } catch {
      setCopied(false)
      setCopyFailed(true)
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }

  return (
    <FormDialog
      title={m.settings_invite_link_heading()}
      description={m.settings_invite_link_intro({ email: link.email })}
      onClose={onClose}
      dirty={!copied}
      warnOnDirty={!copied}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="invite-link-copy"
            onClick={() => void copyLink()}
          >
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? m.settings_invite_link_copied() : m.settings_invite_link_copy()}
          </Button>
          <Button type="button" size="sm" data-testid="invite-link-done" onClick={onClose}>
            {m.settings_invite_link_done()}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="issued-invite-link" className="text-sm font-medium text-ink">
          {m.settings_invite_link_label()}
        </label>
        <Input
          ref={inputRef}
          id="issued-invite-link"
          type="text"
          readOnly
          value={link.url}
          data-testid="invite-link-input"
          onFocus={(event) => event.currentTarget.select()}
          className="font-mono text-xs"
        />
        {copyFailed && <FieldError>{m.settings_invite_link_copy_failed()}</FieldError>}
      </div>
    </FormDialog>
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

function OutstandingInvites(props: OutstandingInvitesProps & { clearSearch(): void }) {
  const list = props.invitations
  return (
    <div data-testid="outstanding-invites" className="flex flex-col gap-3">
      {/* A failed read keeps the rows it last read. */}
      {list.error !== null && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-destructive">{list.error}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void list.reload()}>
            {m.settings_members_retry()}
          </Button>
        </div>
      )}
      <InvitationRows {...props} />
    </div>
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
      <TeamTable
        title={m.settings_invites_outstanding_heading()}
        columns={[
          m.settings_member_col_email(),
          m.settings_invite_role_label(),
          m.settings_member_col_actions(),
        ]}
      >
        {rows.map((invitation) => {
          const expired = Date.parse(invitation.expiresAt) <= renderedAt
          return (
            <tr key={invitation.id} data-testid="invite-row">
              <td className="max-w-52">
                <span
                  className="block font-medium wrap-anywhere text-ink"
                  title={invitation.preauthEmail}
                >
                  {invitation.preauthEmail}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {resolveInvitationStatus(invitation, expired).replace(/^\s*·\s*/, '')}
                </span>
              </td>
              <td>{resolveRoleLabel(invitation.role)}</td>
              <td className="text-right">
                {/* An expired invitation can only be replaced by a new one, so it offers no action. */}
                {!expired && (
                  <div className="flex flex-wrap justify-end gap-2">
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
                      aria-label={m.settings_invite_revoke_aria({ email: invitation.preauthEmail })}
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
      </TeamTable>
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
