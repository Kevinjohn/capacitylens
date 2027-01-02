import { useLayoutEffect, useRef, useState } from 'react'
import { isOwnerOrAdmin } from '@capacitylens/shared/domain/access'
import { useAuth } from '@/auth/authContext'
import { useCan, usePermissionStatus, useRole } from '@/auth/permissionContext'
import { resolveAccessSummary } from '@/lib/accessCopy'
import { MembersSection } from './MembersSection'
import { AdmissionRequestsPanel } from './AdmissionRequestsPanel'
import { useStore } from '@/store/useStore'
import { OwnershipTransferCard } from './OwnershipTransferCard'
import { ListPage } from '@/components/common/ui'
import { SectionNav } from '@/components/common/SectionNav'
import { TeamSection } from './TeamSection'
import { CompanyAuditLog } from './CompanyAuditLog'
import { m } from '@/i18n'

interface AccessManagementProps {
  masqueradeActive: boolean
  permissionStatus: ReturnType<typeof usePermissionStatus>
}

function AccessManagement({ masqueradeActive, permissionStatus }: AccessManagementProps) {
  if (permissionStatus !== 'resolved') {
    return (
      <TeamSection
        title={m.access_management_heading()}
        description={resolveAccessSummary({ permissionStatus, role: null })}
      />
    )
  }

  return (
    <TeamSection
      title={m.access_management_heading()}
      description={
        masqueradeActive ? m.access_management_masquerade() : m.access_management_restricted()
      }
    />
  )
}

type ManagementPanel = 'members' | 'invitations' | 'approvals' | 'ownership' | 'audit'

function ManagementPanels({
  companyId,
  mayInvite,
  showApprovals,
  showOwnership,
  showAudit,
}: {
  companyId: string | null
  mayInvite: boolean
  showApprovals: boolean
  showOwnership: boolean
  showAudit: boolean
}) {
  const [selected, setSelected] = useState<ManagementPanel>('members')
  const managementRef = useRef<HTMLDivElement>(null)
  const navRef = useRef<HTMLDivElement>(null)
  const lastFocused = useRef<HTMLElement | null>(null)
  const previousAvailability = useRef({ mayInvite, showApprovals, showOwnership, showAudit })
  const options: { value: ManagementPanel; label: string }[] = [
    { value: 'members', label: m.settings_members_heading() },
  ]
  if (mayInvite) options.push({ value: 'invitations', label: m.settings_invites_heading() })
  if (showApprovals) options.push({ value: 'approvals', label: m.settings_admission_heading() })
  if (showOwnership) options.push({ value: 'ownership', label: m.ownership_transfer_submit() })
  if (showAudit) options.push({ value: 'audit', label: m.audit_log_tab() })
  const panel = options.some((option) => option.value === selected) ? selected : 'members'
  if (panel !== selected) setSelected(panel)
  useLayoutEffect(() => {
    const previous = previousAvailability.current
    previousAvailability.current = { mayInvite, showApprovals, showOwnership, showAudit }
    const optionRemoved =
      (previous.mayInvite && !mayInvite) ||
      (previous.showApprovals && !showApprovals) ||
      (previous.showOwnership && !showOwnership) ||
      (previous.showAudit && !showAudit)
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
  }, [mayInvite, showApprovals, showOwnership, showAudit])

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
          {panel === 'ownership' && <OwnershipTransferCard />}
          {panel === 'audit' && showAudit && <CompanyAuditLog companyId={companyId} />}
        </SectionNav>
      </div>
    </div>
  )
}

/** Coordinates member management, invitations, admission approval, ownership and audit access. */
export function TeamAccessView() {
  const activeCompanyId = useStore((state) => state.activeCompanyId)
  const { user } = useAuth()
  const role = useRole()
  const permissionStatus = usePermissionStatus()
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  const resolvedRole = permissionStatus === 'resolved' ? role : null
  const mayManage = useCan('members:manage')
  const mayInvite = useCan('invitations:manage')
  const showApprovals = !masqueradeActive && isOwnerOrAdmin(resolvedRole)
  const mayTransferOwnership = useCan('ownership:transfer')
  const mayReadAudit = useCan('audit:read')
  const showAudit = !masqueradeActive && resolvedRole === 'owner' && mayReadAudit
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
            showAudit={showAudit}
            showOwnership={
              user !== null && !masqueradeActive && resolvedRole === 'owner' && mayTransferOwnership
            }
          />
        )}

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
      </div>
    </ListPage>
  )
}
