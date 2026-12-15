import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { PlanningService } from '#services/planning_service'
import {
  planningArchiveValidator,
  planningMutationValidator,
  planningReadValidator,
} from '#validators/planning'
import { CurrentActorService } from '#services/auth/current_actor_service'

/** Planning reads, archive recovery reads and the single planning mutation route. */
@inject()
export default class PlanningController {
  #currentActor: CurrentActorService
  #planning: PlanningService

  constructor(currentActor: CurrentActorService, planning: PlanningService) {
    this.#currentActor = currentActor
    this.#planning = planning
  }

  async show({ signIn, request, serialize }: HttpContext) {
    const { ifRevision, params } = await request.validateUsing(planningReadValidator)
    const { companyId } = params
    return serialize(
      await this.#currentActor.withActor(signIn, ({ actor, trx }) =>
        this.#planning.readPlanning({ actor, trx }, companyId, {
          ifRevision,
        })
      )
    )
  }

  /** The planning page's archive recovery read. */
  async archive({ signIn, request, serialize }: HttpContext) {
    const { params } = await request.validateUsing(planningArchiveValidator)
    const { companyId } = params
    return serialize(
      await this.#currentActor.withActor(signIn, ({ actor, trx }) =>
        this.#planning.readArchiveRecovery({ actor, trx }, companyId)
      )
    )
  }

  /** Runs one planning operation; the validated intent, not the URL, names it. */
  async store({ request, signIn, requestLog, serialize }: HttpContext) {
    const { params, ...input } = await request.validateUsing(planningMutationValidator)
    requestLog.planningOperation = input.intent.operation
    const { companyId } = params
    return serialize(
      await this.#currentActor.withActor(signIn, ({ actor, trx }) =>
        this.#planning.mutatePlanning({ trx, actor, companyId, input })
      )
    )
  }
}
