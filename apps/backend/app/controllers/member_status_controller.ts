import { inject } from '@adonisjs/core'
import { MemberMutationService } from '#services/membership/member_mutation_service'
import { MemberMutationRequestService } from '#services/membership/member_mutation_request_service'
import { closePlanningEventStreamsForCompanyUser } from '#services/planning/planning_events_service'
import type { HttpContext } from '@adonisjs/core/http'
import { changeStatusValidator } from '#validators/member'

/** A member's status, changed under live management permission. */
@inject()
export default class MemberStatusController {
  #memberMutations: MemberMutationService
  #memberMutationRequests: MemberMutationRequestService

  constructor(
    memberMutations: MemberMutationService,
    memberMutationRequests: MemberMutationRequestService
  ) {
    this.#memberMutations = memberMutations
    this.#memberMutationRequests = memberMutationRequests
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
      closePlanningEventStreamsForCompanyUser(companyId, userId)
    }
    return serialize(result)
  }
}
