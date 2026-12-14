import { useId, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import type { AccessGrant } from '@capacitylens/shared/domain/access'
import { useAccessGrant, usePermissionStatus, useRole } from '@/auth/permissionContext'
import { resolveAccessLabel, resolveAccessSummary } from '@/lib/accessCopy'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useStore } from '@/store/useStore'
import { m } from '@/i18n'
import { TeamSection } from '@/components/team/TeamSection'

interface PermissionRow {
  label: string
  allowed: boolean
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

/** Shows the active company's effective access, including read-only View as member grants. */
export function CurrentAccessSection() {
  const role = useRole()
  const permissionStatus = usePermissionStatus()
  const effectiveRole = permissionStatus === 'resolved' ? role : null
  const grant = useAccessGrant()
  const masqueradeActive = useStore((state) => state.masquerade.kind !== 'inactive')
  const accessCopyInput = { permissionStatus, role: effectiveRole }
  const accessLabel = resolveAccessLabel(accessCopyInput)
  const accessSummary = masqueradeActive
    ? m.notice_masquerade_read_only()
    : resolveAccessSummary(accessCopyInput)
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
