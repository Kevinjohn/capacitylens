import access from '#config/access_control'
import type { Role } from '@capacitylens/shared/account/types'
import {
  canSeePrivateNames,
  canSeeTimeOffNote,
  type AccessGrant,
} from '@capacitylens/shared/domain/access'

/**
 * The permission keys and field-visibility flags `role` holds, for the browser to show or hide
 * controls. A view-as is read-only, so it keeps only `planning:read`; the flags stay the role's,
 * matching the projection the target receives. Server enforcement does not read this.
 */
export function buildAccessGrant(role: Role, viewingAs: boolean): AccessGrant {
  const held = access.permissionsFor(role)
  return {
    permissions: viewingAs ? held.filter((key) => key === 'planning:read') : held,
    canSeePrivateNames: canSeePrivateNames(role),
    canSeeTimeOffNote: canSeeTimeOffNote(role),
  }
}
