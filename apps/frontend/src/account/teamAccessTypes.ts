import { isRole } from '@capacitylens/shared/account/types'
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

/** Where one member or invitation list's page sits: the page shown, its size and how many rows match. */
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

/** One page of the open invitations, as `GET /api/v1/companies/:companyId/invitations` answers it. */
export interface InvitationList {
  invitations: TeamInvitation[]
  page: MemberPage
}

/** The page and email search of one open invitations read. */
export interface InvitationListQuery {
  page: number
  search: string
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

/** The status, company scope, search text and page cursor of one admission request list read. */
export interface AdmissionListQuery {
  companyId?: string
  status: AdmissionQueueStatus
  search?: string
  cursor?: string
}

/** One page of one admission request list and the cursor of the next page, or null. */
export interface AdmissionRequestList {
  requests: AdmissionRequest[]
  nextCursor: string | null
}

/** The company-wide Team & access read: everything on the screen except the paged lists. */
export type TeamSnapshot = Pick<
  TeamReadResponse,
  'viewerRole' | 'linkedResourceIds' | 'ownershipCandidates' | 'resourceCandidates'
>

type InvitationRow = Route.Response<'api.invitations.index'>['data'][number]

/** Validates an invitation row from the server response, filtering out owner or undated entries. */
export function toTeamInvitation({
  id,
  role,
  preauthEmail,
  expiresAt,
  createdAt,
}: InvitationRow): TeamInvitation[] {
  if (!isRole(role) || role === 'owner' || expiresAt === null || createdAt === null) return []
  return [{ id: String(id), role, preauthEmail, expiresAt, createdAt }]
}

type ListMetadata =
  | Route.Response<'api.members.index'>['metadata']
  | Route.Response<'api.invitations.index'>['metadata']

/** Extracts offset pagination metadata from a member or invitation list response. */
export function toListPage(metadata: ListMetadata): MemberPage {
  if (!('currentPage' in metadata)) throw new Error('The list answered without a page.')
  const { currentPage, perPage, total } = metadata
  return { currentPage, perPage, total }
}

type AdmissionListMetadata = Route.Response<'api.admission_requests.index'>['metadata']

/** Extracts cursor pagination metadata from an admission request list response. */
export function toNextCursor(metadata: AdmissionListMetadata): string | null {
  if (!('nextCursor' in metadata)) throw new Error('The admission list answered without a cursor.')
  return metadata.nextCursor
}
