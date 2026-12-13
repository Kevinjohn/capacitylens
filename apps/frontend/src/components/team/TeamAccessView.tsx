import { useId, useLayoutEffect, useRef, useState } from 'react'
import { isOwnerOrAdmin } from '@capacitylens/shared/domain/access'
import type { AccessGrant, Role } from '@capacitylens/shared/domain/access'
import { useAuth } from '@/auth/authContext'
import { useAccessGrant, useCan, usePermissionStatus, useRole } from '@/auth/permissionContext'
import { resolveAccessLabel, resolveAccessSummary } from '@/lib/accessCopy'
import { MembersSection } from './MembersSection'
import { AdmissionRequestsPanel } from './AdmissionRequestsPanel'
import { useStore } from '@/store/useStore'
import { OwnershipTransferCard } from './OwnershipTransferCard'
import { Badge } from '@/components/ui/badge'
import { Check, ChevronDown, X } from 'lucide-react'
import { ListPage } from '@/components/common/ui'
import { SectionNav } from '@/components/common/SectionNav'
import { Button } from '@/components/ui/button'
import { TeamSection } from './TeamSection'
import { m } from '@/i18n'

interface PermissionRow {
  label: string
  allowed: boolean
}

interface CurrentAccessSectionProps {
  accessLabel: string
  accessSummary: string
  effectiveRole: Role | null
  grant: AccessGrant
}

interface AccessManagementProps {
  masqueradeActive: boolean
  permissionStatus: ReturnType<typeof usePermissionStatus>
}

// Rendered from the server's grant, so a view-as lists only what the read-only view allows.
function listPermissions(grant: AccessGrant): PermissionRow[] {
  const hasPermission = (key: AccessGrant['permissions'][number]) => grant.permissions.includes(key)
  return [
    { label: m.access_cap_view_schedule(), allowed: hasPermission('planning:read') },
    { label: m.access_cap_edit_schedule(), allowed: hasPermission('planning:write') },
    { label: m.access_cap_manage_team(), allowed: hasPermission('members:manage') },
    { label: m.access_cap_time_off_notes(), allowed: grant.canSeeTimeOffNote },
    { label: m.access_cap_private_names(), allowed: grant.canSeePrivateNames },
    { label: m.access_cap_transfer_owner(), allowed: hasPermission('ownership:transfer') },
  ]
}

function PermissionList({ grant }: { grant: AccessGrant }) {
  return (
    <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2" aria-label={m.access_permissions_label()}>
      {listPermissions(grant).map((permission) => (
        <li key={permission.label} className="flex items-center gap-2 text-sm text-ink">
          {permission.allowed ? (
            <Check aria-hidden="true" className="size-4 shrink-0 text-brand" />
          ) : (
            <X aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          )}
          <span className="sr-only">
            {permission.allowed ? m.access_cap_allowed() : m.access_cap_not_allowed()}
          </span>
          <span className={permission.allowed ? undefined : 'text-muted-foreground'}>
            {permission.label}
          </span>
        </li>
      ))}
    </ul>
  )
}

function CurrentAccessSection({
  accessLabel,
  accessSummary,
  effectiveRole,
  grant,
}: CurrentAccessSectionProps) {
  const [permissionsOpen, setPermissionsOpen] = useState(false)
  const permissionsId = useId()
  const badgeVariant = effectiveRole === 'viewer' || !effectiveRole ? 'outline' : 'default'
  return (
    <TeamSection
      title={m.access_current_heading()}
      description={accessSummary}
      actions={<Badge variant={badgeVariant}>{accessLabel}</Badge>}
      testId="current-access"
    >
      {effectiveRole && (
        <div className="flex flex-col items-start gap-2">
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto px-0 py-0 has-[>svg]:px-0"
            aria-expanded={permissionsOpen}
            aria-controls={permissionsId}
            data-testid="permissions-toggle"
            onClick={() => setPermissionsOpen((open) => !open)}
          >
            {permissionsOpen ? m.access_permissions_hide() : m.access_permissions_show()}
            <ChevronDown
              data-icon="inline-end"
              aria-hidden="true"
              className={permissionsOpen ? 'rotate-180' : undefined}
            />
          </Button>
          <div id={permissionsId} hidden={!permissionsOpen}>
            {permissionsOpen && <PermissionList grant={grant} />}
          </div>
        </div>
      )}
    </TeamSection>
  )
}

function AccessManagement({ masqueradeActive, permissionStatus }: AccessManagementProps) {
  if (permissionStatus !== 'resolved') return null

  return (
    <TeamSection
      title={m.access_management_heading()}
      description={
        masqueradeActive ? m.access_management_masquerade() : m.access_management_restricted()
      }
    />
  )
}

type ManagementPanel = 'members' | 'invitations' | 'approvals'

function ManagementPanels({
  companyId,
  mayInvite,
  showApprovals,
}: {
  companyId: string | null
  mayInvite: boolean
  showApprovals: boolean
}) {
  const [selected, setSelected] = useState<ManagementPanel>('members')
  const managementRef = useRef<HTMLDivElement>(null)
  const navRef = useRef<HTMLDivElement>(null)
  const lastFocused = useRef<HTMLElement | null>(null)
  const previousAvailability = useRef({ mayInvite, showApprovals })
  const options: { value: ManagementPanel; label: string }[] = [
    { value: 'members', label: m.settings_members_heading() },
  ]
  if (mayInvite) options.push({ value: 'invitations', label: m.settings_invites_heading() })
  if (showApprovals) options.push({ value: 'approvals', label: m.settings_admission_heading() })
  const panel = options.some((option) => option.value === selected) ? selected : 'members'
  if (panel !== selected) setSelected(panel)
  useLayoutEffect(() => {
    const previous = previousAvailability.current
    previousAvailability.current = { mayInvite, showApprovals }
    const optionRemoved =
      (previous.mayInvite && !mayInvite) || (previous.showApprovals && !showApprovals)
    // The browser may already have moved focus to the body when the old panel was removed.
    const focused = lastFocused.current
    if (
      optionRemoved &&
      focused &&
      (!focused.isConnected || focused.closest('[hidden]')) &&
      (document.activeElement === document.body || document.activeElement === focused)
    ) {
      const target =
        navRef.current?.querySelector<HTMLElement>(
          '[role="tablist"] [role="tab"][aria-selected="true"]'
        ) ??
        managementRef.current?.querySelector<HTMLElement>('h2[tabindex="-1"]') ??
        managementRef.current
      target?.focus()
    }
  }, [mayInvite, showApprovals])

  return (
    <div
      ref={managementRef}
      tabIndex={-1}
      onFocusCapture={(event) => {
        lastFocused.current = event.target
      }}
      onBlurCapture={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          lastFocused.current = null
        }
      }}
    >
      <div ref={navRef}>
        <SectionNav
          label={m.access_management_heading()}
          value={panel}
          options={options}
          onChange={setSelected}
        >
          <MembersSection
            showMembers={panel === 'members'}
            showInvitations={panel === 'invitations'}
          />
          {showApprovals && (
            <div hidden={panel !== 'approvals'}>
              <AdmissionRequestsPanel companyId={companyId} />
            </div>
          )}
        </SectionNav>
      </div>
    </div>
  )
}

/** Coordinates member management, invitations, admission approval, and ownership. */
export function TeamAccessView() {
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const { user } = useAuth()
  const role = useRole()
  const permissionStatus = usePermissionStatus()
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  const resolvedRole = permissionStatus === 'resolved' ? role : null
  const effectiveRole: Role | null = resolvedRole
  const grant = useAccessGrant()
  const mayManage = useCan('members:manage')
  const mayInvite = useCan('invitations:manage')
  const showApprovals = !masqueradeActive && isOwnerOrAdmin(resolvedRole)
  const mayTransferOwnership = useCan('ownership:transfer')
  const accessCopyInput = {
    permissionStatus,
    role: resolvedRole,
  }
  const accessLabel = resolveAccessLabel(accessCopyInput)
  // A view-as is read-only whatever the viewed member's role, so the role summary would overclaim.
  const accessSummary = masqueradeActive
    ? m.notice_masquerade_read_only()
    : resolveAccessSummary(accessCopyInput)

  return (
    <ListPage title={m.access_title()} wide>
      <div className="space-y-6">
        {/* Resolve permission before mounting: lower roles must not issue privileged directory reads
            merely by visiting this page. */}
        {mayManage && (
          <ManagementPanels
            key={JSON.stringify([activeCompanyId, user?.id])}
            companyId={activeCompanyId}
            mayInvite={mayInvite}
            showApprovals={showApprovals}
          />
        )}

        <CurrentAccessSection
          accessLabel={accessLabel}
          accessSummary={accessSummary}
          effectiveRole={effectiveRole}
          grant={grant}
        />

        {!mayManage && (
          <AccessManagement
            masqueradeActive={masqueradeActive}
            permissionStatus={permissionStatus}
          />
        )}

        {!mayManage && showApprovals && (
          <AdmissionRequestsPanel
            key={JSON.stringify([activeCompanyId, user?.id])}
            companyId={activeCompanyId}
          />
        )}

        {/* Ownership changes remain an online action of the real Owner, never the masqueraded target. */}
        {!masqueradeActive && mayTransferOwnership && <OwnershipTransferCard />}
      </div>
    </ListPage>
  )
}
