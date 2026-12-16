import { inject } from '@adonisjs/core'
import { MemberMutationService } from '#services/membership/member_mutation_service'
import { MemberMutationRequestService } from '#services/membership/member_mutation_request_service'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import type { HttpContext } from '@adonisjs/core/http'
import { changeStatusValidator } from '#validators/member'

/** A member's status, changed under live management permission. */
@inject()
export default class MemberStatusController {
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

  async update({ signIn, request, serialize }: HttpContext) {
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
}
