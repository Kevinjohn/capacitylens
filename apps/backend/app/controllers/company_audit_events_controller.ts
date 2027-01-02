import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { CompanyAuditEventService } from '#services/company_audit_event_service'
import { listAuditEventsValidator } from '#validators/audit_event'

/** Returns the live, Owner-only activity timeline for one company. */
@inject()
export default class CompanyAuditEventsController {
  #currentActor: CurrentActorService
  #auditEvents: CompanyAuditEventService

  constructor(currentActor: CurrentActorService, auditEvents: CompanyAuditEventService) {
    this.#currentActor = currentActor
    this.#auditEvents = auditEvents
  }

  async index({ signIn, request, serialize }: HttpContext) {
    const { params, cursor } = await request.validateUsing(listAuditEventsValidator)
    const result = await this.#currentActor.withActor(signIn, (context) =>
      this.#auditEvents.list(context, params.companyId, cursor)
    )
    return serialize(result)
  }
}
