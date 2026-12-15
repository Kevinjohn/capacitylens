import { inject } from '@adonisjs/core'
import { MemberMutationService } from '#services/membership/member_mutation_service'
import { MemberMutationRequestService } from '#services/membership/member_mutation_request_service'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import type { HttpContext } from '@adonisjs/core/http'
import { revokeMemberSessionsValidator } from '#validators/member'

/** Another member's sign-ins, ended under live management permission. */
@inject()
export default class MemberSessionsController {
  #memberMutations: MemberMutationService
  #memberMutationRequests: MemberMutationRequestService
  #planningEvents: PlanningEventsService

  constructor(
    memberMutations: MemberMutationService,
    memberMutationRequests: MemberMutationRequestService,
    planningEvents: PlanningEventsService
  ) {
    this.#memberMutations = memberMutations
    this.#memberMutationRequests = memberMutationRequests
    this.#planningEvents = planningEvents
  }

  async destroy({ signIn, request, serialize }: HttpContext) {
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
}
