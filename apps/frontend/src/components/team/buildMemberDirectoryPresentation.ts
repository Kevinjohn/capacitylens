import { ROLES } from '@capacitylens/shared/account/types'
import type { PermissionKey, Role } from '@capacitylens/shared/domain/access'
import type { TeamInvitation } from '@/account/teamAccessApi'
import { resolveRoleLabel } from '@/lib/accessCopy'

// Exclude Owner from ordinary role choices because ownership changes only through transfer. Resolve role labels at render so they follow the active locale.
const ASSIGNABLE_ROLES: readonly Role[] = ROLES.filter((role) => role !== 'owner')
const ROLE_PRIORITY: Readonly<Record<Role, number>> = { owner: 0, admin: 1, editor: 2, viewer: 3 }
const compareText = (left: string | null | undefined, right: string | null | undefined) =>
  (left ?? '').localeCompare(right ?? '', undefined, { sensitivity: 'base' })

/** Orders invitations consistently for the member directory. */
export function sortInvitationsForPresentation(
  invitations: readonly TeamInvitation[]
): TeamInvitation[] {
  return [...invitations].sort(
    (left, right) =>
      ROLE_PRIORITY[left.role] - ROLE_PRIORITY[right.role] ||
      compareText(left.preauthEmail, right.preauthEmail) ||
      compareText(left.createdAt, right.createdAt) ||
      compareText(left.id, right.id)
  )
}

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
