import type {
  AdmissionQueueStatus,
  InvitationRole,
  MembershipStatus,
} from '@capacitylens/shared/account/types'
import type { Route } from '@capacitylens/backend/registry'

/** The company-wide payload returned by `GET /api/v1/companies/:companyId/team`. */
type TeamReadResponse = Route.Response<'api.team.show'>['data']

/** A company member and the resource-link state shown in team access. */
export type TeamMember = Route.Response<'api.members.index'>['data'][number]

/** Where one member list's page sits: the page shown, its size and how many members match. */
export interface MemberPage {
  currentPage: number
  perPage: number
  total: number
}

/** One page of one member list, as `GET /api/v1/companies/:companyId/members` answers it. */
export interface MemberList {
  members: TeamMember[]
  page: MemberPage
}

/** The status, page and search text of one member list read. */
export interface MemberListQuery {
  status: MembershipStatus
  page: number
  search: string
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
  approval: AdmissionQueueStatus
}

/** The status, search text and page cursor of one admission request list read. */
export interface AdmissionListQuery {
  status: AdmissionQueueStatus
  search?: string
  cursor?: string
}

/** One page of one admission request list and the cursor of the next page, or null. */
export interface AdmissionRequestList {
  requests: AdmissionRequest[]
  nextCursor: string | null
}

/** The company-wide Team & access read: everything on the screen except the member lists. */
export type TeamSnapshot = Pick<
  TeamReadResponse,
  | 'viewerRole'
  | 'linkedResourceIds'
  | 'ownershipCandidates'
  | 'signInTrackingEnabled'
  | 'resourceCandidates'
> & {
  invites: TeamInvitation[]
}
