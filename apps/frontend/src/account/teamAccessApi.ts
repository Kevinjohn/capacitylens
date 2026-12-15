// Account administration answers here so Team and access view models consume semantic outcomes.
import { isRole } from '@capacitylens/shared/account/types'
import type { InvitationRole, MembershipStatus } from '@capacitylens/shared/account/types'
import type { Role } from '@capacitylens/shared/domain/access'
import type { Route } from '@capacitylens/backend/registry'
import { requestApi, requestMutation } from '@/api/queryClient'
import type { RouteMutation } from '@/api/queryClient'
import { readApiFailure } from '@/api/productHttpError'
import { readOperationResult, readResult } from './accessResult'
import type { TeamAccessResult } from './accessResult'
import type {
  AdmissionListQuery,
  AdmissionRequest,
  AdmissionRequestList,
  InvitationList,
  InvitationListQuery,
  MemberList,
  MemberListQuery,
  MemberPage,
  TeamInvitation,
  TeamSnapshot,
} from './teamAccessTypes'

export { resolveRefusalMessage, type TeamAccessResult } from './accessResult'
export type {
  TeamMember,
  MemberList,
  MemberPage,
  MemberListQuery,
  InvitationList,
  InvitationListQuery,
  TeamInvitation,
  AdmissionRequest,
  AdmissionListQuery,
  AdmissionRequestList,
  TeamSnapshot,
} from './teamAccessTypes'
export type { OwnershipTransferReceipt } from '@capacitylens/shared/account/types'

const acceptNoContent = (): true => true

const withSignal = (signal: AbortSignal | undefined) => (signal ? { signal } : {})

type InvitationRow = Route.Response<'api.invitations.index'>['data'][number]

// An owner is never invited, and a pending invitation always carries its dates.
function toInvitation({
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

// The member and invitation lists always page by offset; cursor metadata here would be a server defect.
function toListPage(metadata: ListMetadata): MemberPage {
  if (!('currentPage' in metadata)) throw new Error('The list answered without a page.')
  const { currentPage, perPage, total } = metadata
  return { currentPage, perPage, total }
}

type AdmissionListMetadata = Route.Response<'api.admission_requests.index'>['metadata']

// The admission request list always pages by cursor; offset metadata here would be a server defect.
function toNextCursor(metadata: AdmissionListMetadata): string | null {
  if (!('nextCursor' in metadata)) throw new Error('The admission list answered without a cursor.')
  return metadata.nextCursor
}

/**
 * Typed requests for team and access administration. Each write takes the `mutateAsync` of its
 * route's `useMutation(api.<route>.mutationOptions())` and reads the answer.
 */
export const teamAccessApi = {
  /** Reads the company-wide Team & access state that is not listed a page at a time. */
  async getTeam(companyId: string, signal?: AbortSignal): Promise<TeamAccessResult<TeamSnapshot>> {
    const result = await requestApi('api.team.show', {
      params: { companyId },
      ...withSignal(signal),
    })
    return readResult(result, ({ data }) => ({
      viewerRole: data.viewerRole,
      linkedResourceIds: data.linkedResourceIds,
      ownershipCandidates: data.ownershipCandidates,
      signInTrackingEnabled: data.signInTrackingEnabled,
      resourceCandidates: data.resourceCandidates,
    }))
  },

  /** Reads one page of the admission requests with `status`, matching `search` when it is set. */
  async listAdmissionRequests(
    query: AdmissionListQuery,
    signal?: AbortSignal
  ): Promise<TeamAccessResult<AdmissionRequestList>> {
    const result = await requestApi('api.admission_requests.index', {
      query,
      ...withSignal(signal),
    })
    return readResult(result, ({ data, metadata }) => ({
      requests: data.map((item): AdmissionRequest => ({
        userId: String(item.userId),
        email: item.email,
        requestedAt: item.requestedAt,
        invitedRole: item.invitation?.role ?? null,
        approval: query.status,
      })),
      nextCursor: toNextCursor(metadata),
    }))
  },

  /** Reads one page of the members with `status`, matching `search` when it is not empty. */
  async listMembers(
    companyId: string,
    { status, page, search }: MemberListQuery,
    signal?: AbortSignal
  ): Promise<TeamAccessResult<MemberList>> {
    const result = await requestApi('api.members.index', {
      params: { companyId },
      query: { status, page, ...(search === '' ? {} : { search }) },
      ...withSignal(signal),
    })
    return readResult(result, ({ data, metadata }) => ({
      members: data,
      page: toListPage(metadata),
    }))
  },

  /** Reads one page of the open invitations, matching `search` in their email when it is not empty. */
  async listInvitations(
    companyId: string,
    { page, search }: InvitationListQuery,
    signal?: AbortSignal
  ): Promise<TeamAccessResult<InvitationList>> {
    const result = await requestApi('api.invitations.index', {
      params: { companyId },
      query: { page, ...(search === '' ? {} : { search }) },
      ...withSignal(signal),
    })
    return readResult(result, ({ data, metadata }) => ({
      invitations: data.flatMap(toInvitation),
      page: toListPage(metadata),
    }))
  },

  async setMemberSignInTracking(
    send: RouteMutation<'api.member_sign_in_tracking.update'>,
    {
      companyId,
      enabled,
    }: {
      companyId: string
      enabled: boolean
    }
  ): Promise<TeamAccessResult<boolean>> {
    const result = await requestMutation(send, {
      params: { companyId },
      body: { enabled },
    })
    return readResult(result, ({ data }) => data.enabled)
  },

  async changeMemberRole(
    send: RouteMutation<'api.members.update'>,
    companyId: string,
    userId: string,
    role: Role
  ): Promise<TeamAccessResult<true>> {
    const result = await requestMutation(send, {
      params: { companyId, userId },
      body: { role },
    })
    return readOperationResult(result, acceptNoContent)
  },

  async changeMemberStatus(
    send: RouteMutation<'api.member_status.update'>,
    companyId: string,
    userId: string,
    status: MembershipStatus
  ): Promise<TeamAccessResult<true>> {
    const result = await requestMutation(send, {
      params: { companyId, userId },
      body: { status },
    })
    return readOperationResult(result, acceptNoContent)
  },

  /**
   * Reads the outcome of the generated sign-out-everywhere mutation. A refusal keeps its status and
   * error entry; a failure without a response is rethrown.
   */
  async readSessionRevocation(sent: Promise<unknown>): Promise<TeamAccessResult<true>> {
    try {
      await sent
      return { kind: 'ok', status: 200, value: true }
    } catch (error) {
      const failure = readApiFailure(error)
      if (!failure) throw error
      return readOperationResult({ ok: false, failure }, acceptNoContent)
    }
  },

  async setMemberResourceLink(
    send: RouteMutation<'api.member_resource_link.update'>,
    input: {
      companyId: string
      userId: string
      resourceId: string
      expectedRevision: string | null
    }
  ) {
    const result = await requestMutation(send, {
      params: { companyId: input.companyId, userId: input.userId },
      body: { resourceId: input.resourceId, expectedRevision: input.expectedRevision },
    })
    // A 409 to a link change is an unknown outcome, so the screen re-reads the link; only a stale
    // View as member context, refused before the change runs, is a refusal.
    return readOperationResult(
      result,
      ({ data }) => ({ resourceId: data.resourceId, revision: data.revision }),
      409
    )
  },

  async clearMemberResourceLink(
    send: RouteMutation<'api.member_resource_link.destroy'>,
    companyId: string,
    userId: string,
    expectedRevision: string
  ) {
    const result = await requestMutation(send, {
      params: { companyId, userId },
      body: { expectedRevision },
    })
    return readOperationResult(result, acceptNoContent, 409)
  },

  /**
   * Creates a new invitation. When email delivery is configured, `emailed: true`; when email
   * delivery is unconfigured, `emailed: false` with a one-time `inviteUrl` to copy and share;
   * `emailed: false` with `inviteUrl: null` means it was stored but email delivery failed;
   * `alreadyInvited` means the address has a pending invitation and nothing was created or sent.
   */
  async createInvitation(
    send: RouteMutation<'api.invitations.store'>,
    input: {
      companyId: string
      role: InvitationRole
      email: string
    }
  ): Promise<
    | TeamAccessResult<{
        emailed: boolean
        inviteUrl: string | null
        linkUnavailable: boolean
        invitation: TeamInvitation | null
      }>
    | { kind: 'alreadyInvited'; status: 409 }
  > {
    const result = await requestMutation(send, { body: input })
    if (
      !result.ok &&
      result.failure.status === 409 &&
      result.failure.code === 'E_ACCOUNT_KIT_INVITATION_PENDING'
    ) {
      return { kind: 'alreadyInvited', status: 409 }
    }
    return readOperationResult(result, ({ data }) => ({
      emailed: data.emailed,
      inviteUrl: 'inviteUrl' in data && typeof data.inviteUrl === 'string' ? data.inviteUrl : null,
      linkUnavailable: 'linkUnavailable' in data && data.linkUnavailable === true,
      invitation: 'id' in data ? (toInvitation(data)[0] ?? null) : null,
    }))
  },

  /** Issues a fresh link for a pending invitation (emailed or copyable); the earlier link stops working. */
  async resendInvitation(
    send: RouteMutation<'api.invitation_deliveries.store'>,
    companyId: string,
    invitationId: string
  ): Promise<
    TeamAccessResult<{
      emailed: boolean
      inviteUrl: string | null
      linkUnavailable: boolean
      invitation: TeamInvitation | null
    }>
  > {
    const result = await requestMutation(send, {
      params: { companyId, id: invitationId },
    })
    return readOperationResult(result, ({ data }) => ({
      emailed: data.emailed,
      inviteUrl: 'inviteUrl' in data && typeof data.inviteUrl === 'string' ? data.inviteUrl : null,
      linkUnavailable: 'linkUnavailable' in data && data.linkUnavailable === true,
      invitation: 'id' in data ? (toInvitation(data)[0] ?? null) : null,
    }))
  },

  async decideAdmission(
    send: RouteMutation<'api.admission_decisions.store'>,
    userId: string,
    decision: 'approve' | 'reject'
  ): Promise<TeamAccessResult<true>> {
    const result = await requestMutation(send, {
      params: { userId },
      body: { decision },
    })
    return readResult(result, acceptNoContent)
  },

  async revokeInvitation(
    send: RouteMutation<'api.invitations.destroy'>,
    companyId: string,
    invitationId: string
  ): Promise<TeamAccessResult<true>> {
    const result = await requestMutation(send, {
      params: { companyId, id: invitationId },
    })
    return readOperationResult(result, acceptNoContent)
  },

  /** Sends one confirmed owner-to-admin transfer. */
  async transferOwnership(
    send: RouteMutation<'api.ownership_transfers.store'>,
    input: {
      companyId: string
      targetUserId: string
      confirmationId: string
    }
  ) {
    const result = await requestMutation(send, {
      params: { companyId: input.companyId },
      body: { toUserId: input.targetUserId, confirmationId: input.confirmationId },
    })
    return readOperationResult(result, ({ data }) => data)
  },
}
