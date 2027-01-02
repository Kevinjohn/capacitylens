// CapacityLens permissions. `accessPermissions` is the one declaration: the server builds the
// Access Control package from it and enforces it. The browser reads the grant the server sends.
import type { MembershipStatus, Role } from '../account/types.js'
import type { CapacityOverviewAccess } from '../types/entities.js'
export type { Role } from '../account/types.js'

/** Roles lowest first; the Access Control package requires the owner role last. */
export const accessRoles = ['viewer', 'editor', 'admin', 'owner'] as const satisfies readonly Role[]

/** resource -> action -> lowest role allowed. The package requires the members and invitations keys. */
export const accessPermissions = {
  planning: { read: 'viewer', write: 'editor' },
  members: { list: 'admin', manage: 'admin' },
  invitations: { manage: 'admin' },
  masquerade: { use: 'admin' },
  resources: { anonymise: 'admin' },
  ownership: { transfer: 'owner' },
  audit: { read: 'owner' },
  company: { import: 'owner', anonymise: 'owner', language: 'owner' },
} as const satisfies Record<string, Record<string, Role>>

type Permissions = typeof accessPermissions
/** `'planning:read' | 'planning:write' | ...` */
export type PermissionKey = {
  [R in keyof Permissions]: `${R}:${keyof Permissions[R] & string}`
}[keyof Permissions]

/** The effective member's permission keys and field-visibility flags, as the server sends them. */
export interface AccessGrant {
  permissions: PermissionKey[]
  canSeePrivateNames: boolean
  canSeeTimeOffNote: boolean
}

/** Reports whether `role` reaches the lowest role declared for `key`. Unknown roles and keys return false. */
export function can(role: Role, key: PermissionKey): boolean {
  const [resource = '', action = ''] = key.split(':')
  // Own-property checks keep inherited keys such as `__proto__` or `constructor` out of the lookup.
  if (!Object.hasOwn(accessPermissions, resource)) return false
  const actions: Record<string, Role | undefined> = accessPermissions[resource as keyof Permissions]
  const lowest = Object.hasOwn(actions, action) ? actions[action] : undefined
  return lowest !== undefined && accessRoles.indexOf(role) >= accessRoles.indexOf(lowest)
}

/**
 * Reports whether an actor with `actorRole` may view as a member with `targetRole` in the same
 * company: the actor holds `masquerade:use` and the target does not rank above the actor. Unknown roles
 * return false.
 */
export function canMasqueradeAs(actorRole: Role, targetRole: Role): boolean {
  const targetRank = accessRoles.indexOf(targetRole)
  return (
    can(actorRole, 'masquerade:use') &&
    targetRank >= 0 &&
    targetRank <= accessRoles.indexOf(actorRole)
  )
}

/**
 * Reports whether `role` is Owner or Admin. This is the one spelling of that pair for rules that
 * sit beside the permission table; an absent or unknown role returns false.
 */
export function isOwnerOrAdmin(role: Role | null | undefined): boolean {
  return role === 'owner' || role === 'admin'
}

/**
 * Reports whether a membership may receive company ownership: an active Admin. The server also
 * requires the member's admission to be approved, which only it can read. It takes the stored
 * strings as well, so an unknown role or status returns false. Pure.
 */
export function canReceiveOwnership(
  role: Role | string,
  status: MembershipStatus | string
): boolean {
  return role === 'admin' && status === 'active'
}

/** Check whether the caller may see a time-off note.
 * Pure; only owners and admins may see it. This narrows an allowed read payload independently of route authorization. */
export function canSeeTimeOffNote(role: Role): boolean {
  return isOwnerOrAdmin(role)
}

/**
 * Field-level visibility rule for private client/project real names and their stored code-name
 * settings. This is intentionally stricter than time-off notes: the Owner is the sole role
 * that receives the real name; admins, editors and viewers receive the quoted code-name projection.
 */
export function canSeePrivateNames(role: Role): boolean {
  return role === 'owner'
}

/**
 * Decide whether a member may open Capacity Overview under a company's access setting.
 *
 * Pure: no I/O or session state. An absent or malformed setting fails closed to the documented
 * owner/admin default so direct-route callers cannot accidentally expose the page.
 */
export function canViewCapacityOverview(
  role: Role,
  access: CapacityOverviewAccess | undefined
): boolean {
  if (access === 'everyone') return true
  if (access === 'owner_admin_editor') {
    return isOwnerOrAdmin(role) || role === 'editor'
  }
  return isOwnerOrAdmin(role)
}
