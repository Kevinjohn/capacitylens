import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { MemberResourceLinkService } from '#services/member_resources/member_resource_link_service'
import { MemberDirectoryService } from '#services/membership/member_directory_service'
import { MemberMutationRequestService } from '#services/membership/member_mutation_request_service'
import { MemberMutationService } from '#services/membership/member_mutation_service'
import { TeamService } from '#services/membership/team_service'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import MemberTransformer from '#transformers/member_transformer'
import {
  changeRoleValidator,
  changeStatusValidator,
  listMembersValidator,
  revokeMemberSessionsValidator,
} from '#validators/member'
import { clearLinkValidator, setLinkValidator } from '#validators/member_resource'
import { showTeamValidator } from '#validators/team'

/** Lists company members and applies member administration operations under live permission. */
@inject()
export default class MembersController {
  #currentActor: CurrentActorService
  #memberDirectory: MemberDirectoryService
  #memberMutations: MemberMutationService
  #memberMutationRequests: MemberMutationRequestService
  #team: TeamService
  #planningEvents: PlanningEventsService
  #links: MemberResourceLinkService

  constructor(
    currentActor: CurrentActorService,
    memberDirectory: MemberDirectoryService,
    memberMutations: MemberMutationService,
    memberMutationRequests: MemberMutationRequestService,
    team: TeamService,
    planningEvents: PlanningEventsService,
    links: MemberResourceLinkService
  ) {
    this.#currentActor = currentActor
    this.#memberDirectory = memberDirectory
    this.#memberMutations = memberMutations
    this.#memberMutationRequests = memberMutationRequests
    this.#team = team
    this.#planningEvents = planningEvents
    this.#links = links
  }

  /** Returns the company-wide member directory metadata for the Team & access view. */
  async showTeam({ signIn, request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(showTeamValidator)
    return serialize(await this.#team.read(signIn, params.companyId))
  }

  async index({ signIn, request, serialize }: HttpContext) {
    const { params, ...query } = await request.validateUsing(listMembersValidator)
    const page = await this.#currentActor.withActor(signIn, (context) =>
      this.#memberDirectory.listManaged(context, params.companyId, query, {
        baseUrl: request.url(),
      })
    )
    return serialize(MemberTransformer.paginate(page.entries, page.meta))
  }

  async update({ signIn, request, serialize }: HttpContext) {
    const { role, params, headers } = await request.validateUsing(changeRoleValidator)
    const { companyId, userId } = params
    const result = await this.#memberMutationRequests.run(signIn, {
      companyId,
      operation: 'change-member-role',
      headers,
      payload: { userId, role },
      work: (trx, actor) =>
        this.#memberMutations.changeRole(trx, { companyId, actorId: actor.actorId, userId, role }),
    })
    return serialize(result)
  }

  /** Changes a member's status under live management permission. */
  async updateStatus({ signIn, request, serialize }: HttpContext) {
    const { status, params, headers } = await request.validateUsing(changeStatusValidator)
    const { companyId, userId } = params
    const result = await this.#memberMutationRequests.run(signIn, {
      companyId,
      operation: 'change-member-status',
      headers,
      payload: {
        userId,
        status,
      },
      work: (trx, actor) =>
        this.#memberMutations.changeStatus(trx, {
          companyId,
          actorId: actor.actorId,
          userId,
          status,
        }),
    })
    if (status === 'suspended') {
      this.#planningEvents.closeForCompanyUser(companyId, userId)
    }
    return serialize(result)
  }

  /** Ends another member's sign-ins under live management permission. */
  async destroySessions({ signIn, request, serialize }: HttpContext) {
    const { params, headers } = await request.validateUsing(revokeMemberSessionsValidator)
    const { companyId, userId } = params
    const result = await this.#memberMutationRequests.run(signIn, {
      companyId,
      operation: 'revoke-member-sessions',
      headers,
      payload: { userId },
      work: (trx, actor) =>
        this.#memberMutations.revokeSessions(trx, {
          companyId,
          actorId: actor.actorId,
          actorRole: actor.role,
          userId,
        }),
    })
    this.#planningEvents.closeForUser(userId)
    return serialize(result)
  }

  /** Sets a scoped member/person association. */
  async updateResourceLink({ signIn, request, serialize }: HttpContext) {
    const { params, headers, ...body } = await request.validateUsing(setLinkValidator)
    const { companyId, userId } = params
    const result = await this.#memberMutationRequests.run(signIn, {
      companyId,
      operation: 'set-member-resource-link',
      headers,
      payload: { userId, ...body },
      work: async (trx, { actorId }) => {
        const link = await this.#links.set(trx, {
          companyId,
          userId,
          resourceId: body.resourceId,
          expectedRevision: body.expectedRevision,
          actorId,
        })
        return { resourceId: link.resourceId, revision: link.revision }
      },
    })
    return serialize(result)
  }

  /** Clears a scoped member/person association. */
  async destroyResourceLink({ signIn, request, response }: HttpContext) {
    const { params, headers, ...body } = await request.validateUsing(clearLinkValidator)
    const { companyId, userId } = params
    await this.#memberMutationRequests.run(signIn, {
      companyId,
      operation: 'clear-member-resource-link',
      headers,
      payload: { userId, ...body },
      work: async (trx, { actorId }) => {
        await this.#links.clear(trx, {
          companyId,
          userId,
          expectedRevision: body.expectedRevision,
          actorId,
        })
        return { ok: true }
      },
    })
    return response.noContent()
  }
}
