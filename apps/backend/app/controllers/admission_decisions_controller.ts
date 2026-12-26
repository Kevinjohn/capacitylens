import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { AdmissionDecisionService } from '#services/admission/admission_decision_service'
import { decideAdmissionValidator } from '#validators/admission'

/**
 * An Owner or Admin approves or rejects a person's admission. The Account Kit authorises every
 * decision; it sends no notification.
 */
@inject()
export default class AdmissionDecisionsController {
  #decisions: AdmissionDecisionService

  constructor(decisions: AdmissionDecisionService) {
    this.#decisions = decisions
  }

  async store({ auth, request, logger, serialize }: HttpContext) {
    const { decision, companyId, params } = await request.validateUsing(decideAdmissionValidator)
    const actor = auth.getUserOrFail()
    const current = await auth.use('web').current()
    return serialize(
      await this.#decisions.decide({
        actorId: actor.id,
        current,
        userId: params.userId,
        decision,
        companyId,
        logger,
      })
    )
  }
}
