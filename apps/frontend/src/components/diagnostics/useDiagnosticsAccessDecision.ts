import { isOwnerOrAdmin } from '@capacitylens/shared/domain/access'
import type { Role } from '@capacitylens/shared/domain/access'
import { usePermissionStatus, useRole } from '@/auth/permissionContext'
import type { AccessPermissionStatus } from '@/lib/accessCopy'

/** Access outcome for the Diagnostics route and its navigation entries. */
export type DiagnosticsAccessDecision = 'allowed' | 'pending' | 'denied'

/** Resolves Diagnostics access: Owners and Admins once their permission check has resolved. */
export function resolveDiagnosticsAccessDecision({
  role,
  status,
}: {
  role: Role | null
  status: AccessPermissionStatus
}): DiagnosticsAccessDecision {
  if (status === 'pending') return 'pending'
  if (status !== 'resolved' || role === null) return 'denied'
  return isOwnerOrAdmin(role) ? 'allowed' : 'denied'
}

/** Shares the Diagnostics access decision across its route and navigation. */
export function useDiagnosticsAccessDecision() {
  const role = useRole()
  const status = usePermissionStatus()
  return resolveDiagnosticsAccessDecision({ role, status })
}
