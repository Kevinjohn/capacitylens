import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { PlanningService } from '#services/planning_service'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { planningArchiveValidator } from '#validators/planning'

/** The planning page's archive recovery read. */
@inject()
export default class PlanningArchiveController {
  #currentActor: CurrentActorService
  #planning: PlanningService

  constructor(currentActor: CurrentActorService, planning: PlanningService) {
    this.#currentActor = currentActor
    this.#planning = planning
  }

  async show({ signIn, request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(planningArchiveValidator)
    const { companyId } = params
    return serialize(
      await this.#currentActor.withActor(signIn, ({ actor, trx }) =>
        this.#planning.readArchiveRecovery({ actor, trx }, companyId)
      )
    )
  }
}
