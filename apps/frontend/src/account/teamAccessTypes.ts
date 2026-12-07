import type { InvitationRole, MembershipStatus } from '@capacitylens/shared/account/types'
import type { Route } from '@capacitylens/backend/registry'

/** The combined Team & access payload returned by `GET /api/v1/companies/:companyId/team`. */
type TeamReadResponse = Route.Response<'api.team.show'>['data']

/** A company member and the resource-link state shown in team access. */
export type TeamMember = Route.Response<'api.members.index'>['data'][number]

/** Where one member list's page sits: the page shown, its size and how many members match. */
export interface MemberPage {
  currentPage: number
  perPage: number
  total: number
}

/**
 * The company-wide member directory, with the page of each member list shown now: `members` holds
 * the active page, then the suspended page.
 */
export type TeamDirectory = Pick<
  TeamReadResponse,
  | 'viewerRole'
  | 'linkedResourceIds'
  | 'ownershipCandidates'
  | 'signInTrackingEnabled'
  | 'resourceCandidates'
> & {
  members: TeamMember[]
  memberPages: Record<MembershipStatus, MemberPage>
}

/** The page and search text of one member list. */
export interface MemberListQuery {
  search: string
  page: number
}

/** The page and search of each member list, active and suspended, read with the Team & access read. */
export type TeamMemberQuery = Readonly<Record<MembershipStatus, MemberListQuery>>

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
