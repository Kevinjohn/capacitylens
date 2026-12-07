import type { InvitationRole } from '@capacitylens/shared/account/types'
import type { Route } from '@capacitylens/backend/registry'

/** The combined Team & access payload returned by `GET /api/v1/companies/:companyId/team`. */
type TeamReadResponse = Route.Response<'api.team.show'>['data']

/** A company member and the resource-link state shown in team access. */
export type TeamMember = TeamReadResponse['members'][number]

/** One page of members, its position, sign-in tracking state, and resource candidates. */
export type TeamDirectory = Pick<
  TeamReadResponse,
  | 'members'
  | 'memberPages'
  | 'viewerRole'
  | 'linkedResourceIds'
  | 'ownershipCandidates'
  | 'signInTrackingEnabled'
  | 'resourceCandidates'
>

/** Which member page of each section the Team & access read returns, and the search text. */
export interface TeamMemberQuery {
  search: string
  activePage: number
  inactivePage: number
}

/** A pending invitation for one address. */
export interface TeamInvitation {
  id: string
  role: InvitationRole
  preauthEmail: string
  expiresAt: string
  createdAt: string
}

/** A signed-in person waiting for an Owner or Admin to approve their access. */
export interface AdmissionRequest {
  userId: string
  email: string
  requestedAt: string | null
  /** The role an invitation offered, which completion grants when it is assignable. */
  invitedRole: string | null
  /** `pending` waits for a first decision; a declined or revoked person can still be approved. */
  approval: 'pending' | 'rejected' | 'revoked'
}

/** The complete authorized snapshot held for the Team & access screen. */
export interface TeamSnapshot extends TeamDirectory {
  invites: TeamInvitation[]
  admissionRequests: AdmissionRequest[]
}
