import { ROLES } from '@capacitylens/shared/account/types'
import type { PermissionKey, Role } from '@capacitylens/shared/domain/access'
import { resolveRoleLabel } from '@/lib/accessCopy'

// Exclude Owner from ordinary role choices because ownership changes only through transfer. Resolve role labels at render so they follow the active locale.
const ASSIGNABLE_ROLES: readonly Role[] = ROLES.filter((role) => role !== 'owner')

/** Derives role and invitation display state from the reader's role and grant. Pure. */
export function buildMemberDirectoryPresentation(
  permissions: readonly PermissionKey[],
  viewerRole: Role | undefined
) {
  return {
    myRole: viewerRole,
    mayManageInvites: permissions.includes('invitations:manage'),
    mayManageSignInTracking: permissions.includes('members:signInTracking'),
    roleOptions: ASSIGNABLE_ROLES.map((value) => ({ value, label: resolveRoleLabel(value) })),
  }
}
