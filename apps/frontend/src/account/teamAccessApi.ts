// Account administration answers here so Team and access view models consume semantic outcomes.
import { isRole } from '@capacitylens/shared/account/types'
import type { InvitationRole, MembershipStatus } from '@capacitylens/shared/account/types'
import type { Role } from '@capacitylens/shared/domain/access'
import type { Route } from '@capacitylens/backend/registry'
import { requestApi, requestMutation } from '@/api/queryClient'
import type { RouteMutation } from '@/api/queryClient'
import { readApiFailure } from '@/api/productHttpError'
import { readOperationResult, readResult } from './accessResult'
import { DEFAULT_TEAM_MEMBER_QUERY, buildMemberListQuery } from './teamReadQuery'
import type { TeamAccessResult } from './accessResult'
import type {
  AdmissionRequest,
  MemberListQuery,
  MemberPage,
  TeamInvitation,
  TeamMember,
  TeamMemberQuery,
  TeamSnapshot,
} from './teamAccessTypes'

export { resolveRefusalMessage, type TeamAccessResult } from './accessResult'
export type {
  TeamMember,
  MemberPage,
  MemberListQuery,
  TeamDirectory,
  TeamInvitation,
  TeamMemberQuery,
  AdmissionRequest,
  TeamSnapshot,
} from './teamAccessTypes'
export type { OwnershipTransferReceipt } from '@capacitylens/shared/account/types'

const acceptNoContent = (): true => true

const withSignal = (signal: AbortSignal | undefined) => (signal ? { signal } : {})

type InvitationRow = Route.Response<'api.team.show'>['data']['invites'][number]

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

type MemberListMetadata = Route.Response<'api.members.index'>['metadata']

// The members list always pages by offset; cursor metadata here would be a server defect.
function toMemberPage(metadata: MemberListMetadata): MemberPage {
  if (!('currentPage' in metadata)) throw new Error('The members list answered without a page.')
  const { currentPage, perPage, total } = metadata
  return { currentPage, perPage, total }
}

function listMembers(
  companyId: string,
  status: MembershipStatus,
  listQuery: MemberListQuery,
  signal: AbortSignal | undefined
): Promise<TeamAccessResult<{ members: TeamMember[]; page: MemberPage }>> {
  return requestApi('api.members.index', {
    params: { companyId },
    query: buildMemberListQuery(status, listQuery),
    ...withSignal(signal),
  }).then((result) =>
    readResult(result, ({ data, metadata }) => ({ members: data, page: toMemberPage(metadata) }))
  )
}

/**
 * Typed requests for team and access administration. Each write takes the `mutateAsync` of its
 * route's `useMutation(api.<route>.mutationOptions())` and reads the answer.
 */
export const teamAccessApi = {
  /**
   * Reads the Team & access directory, invitations and admission requests, with the asked page and
   * search of the active and the suspended member lists. Any refused read refuses the whole.
   */
  async getTeam(
    companyId: string,
    options: { signal?: AbortSignal; memberQuery?: TeamMemberQuery | undefined } = {}
  ): Promise<TeamAccessResult<TeamSnapshot>> {
    const memberQuery = options.memberQuery ?? DEFAULT_TEAM_MEMBER_QUERY
    const [team, active, suspended] = await Promise.all([
      requestApi('api.team.show', { params: { companyId }, ...withSignal(options.signal) }).then(
        (result) => readResult(result, ({ data }) => data)
      ),
      listMembers(companyId, 'active', memberQuery.active, options.signal),
      listMembers(companyId, 'suspended', memberQuery.suspended, options.signal),
    ])
    if (team.kind !== 'ok') return team
    if (active.kind !== 'ok') return active
    if (suspended.kind !== 'ok') return suspended
    const data = team.value
    return {
      kind: 'ok',
      status: team.status,
      value: {
        members: [...active.value.members, ...suspended.value.members],
        memberPages: { active: active.value.page, suspended: suspended.value.page },
        viewerRole: data.viewerRole,
        linkedResourceIds: data.linkedResourceIds,
        ownershipCandidates: data.ownershipCandidates,
        signInTrackingEnabled: data.signInTrackingEnabled,
        resourceCandidates: data.resourceCandidates,
        invites: data.invites.flatMap(toInvitation),
        admissionRequests: data.admissionRequests.map((item): AdmissionRequest => ({
          userId: String(item.userId),
          email: item.email,
          requestedAt: item.requestedAt,
          invitedRole: item.invitedRole,
          approval: item.approval,
        })),
      },
    }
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
    // Any 409 to a link change is an unknown outcome, so the screen re-reads the link.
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
   * Emails a new invitation. `emailed: false` means it was stored but the email could not be
   * sent; `alreadyInvited` means the address has a pending invitation and nothing was created or
   * sent.
   */
  async createInvitation(
    send: RouteMutation<'api.invitations.store'>,
    input: {
      companyId: string
      role: InvitationRole
      email: string
    }
  ): Promise<
    | TeamAccessResult<{ emailed: boolean; invitation: TeamInvitation | null }>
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
      invitation: 'id' in data ? (toInvitation(data)[0] ?? null) : null,
    }))
  },

  /** Sends a fresh link for a pending invitation; the earlier link stops working. */
  async resendInvitation(
    send: RouteMutation<'api.invitation_deliveries.store'>,
    companyId: string,
    invitationId: string
  ): Promise<TeamAccessResult<{ emailed: boolean; invitation: TeamInvitation | null }>> {
    const result = await requestMutation(send, {
      params: { companyId, id: invitationId },
    })
    return readResult(result, ({ data }) => ({
      emailed: data.emailed,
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
