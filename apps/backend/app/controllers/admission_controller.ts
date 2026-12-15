import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import { AdmissionDecisionService } from '#services/admission/admission_decision_service'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { AdmissionMembershipService } from '#services/membership/admission_membership_service'
import AdmissionRequestTransformer from '#transformers/admission_request_transformer'
import { admissionQueryValidator, decideAdmissionValidator } from '#validators/admission'

/** Admission status, requests, Owner/Admin decisions and membership completion. */
@inject()
export default class AdmissionController {
  #decisions: AdmissionDecisionService
  #admissionMemberships: AdmissionMembershipService
  #currentActor: CurrentActorService

  constructor(
    decisions: AdmissionDecisionService,
    admissionMemberships: AdmissionMembershipService,
    currentActor: CurrentActorService
  ) {
    this.#decisions = decisions
    this.#admissionMemberships = admissionMemberships
    this.#currentActor = currentActor
  }

  /** The caller's own admission status, reachable before admission. */
  async show({ auth, serialize }: HttpContext) {
    const { decision } = await admission.current(await auth.use('web').current())
    return serialize({ decision })
  }

  /** Lists admission requests for an Owner or Admin to decide. */
  async indexRequests({ auth, request, serialize }: HttpContext) {
    const { status, cursor, search } = await request.validateUsing(admissionQueryValidator)
    const actor = auth.getUserOrFail()
    const page = await this.#decisions.listRequests({
      actorId: actor.id,
      current: await auth.use('web').current(),
      status,
      cursor,
      search,
    })
    return serialize(
      AdmissionRequestTransformer.paginate(page.items, { nextCursor: page.nextCursor })
    )
  }

  /** Submits the caller's own admission request, reachable before admission. */
  async storeRequest({ auth, serialize }: HttpContext) {
    const record = await admission.request(await auth.use('web').current())
    return serialize({ requestedAt: record.requestedAt })
  }

  /**
   * An Owner or Admin approves or rejects a person's admission. The Account Kit authorises every
   * decision; it sends no notification.
   */
  async storeDecision({ auth, request, logger, serialize }: HttpContext) {
    const { decision, params } = await request.validateUsing(decideAdmissionValidator)
    const actor = auth.getUserOrFail()
    const current = await auth.use('web').current()
    return serialize(
      await this.#decisions.decide({
        actorId: actor.id,
        current,
        userId: params.userId,
        decision,
        logger,
      })
    )
  }

  /** Creates the admitted caller's missing membership; never restores or changes one. */
  async storeMembership({ signIn, serialize }: HttpContext) {
    const result = await this.#currentActor.withActor(signIn, ({ actor, trx }) =>
      this.#admissionMemberships.completeMembership(actor.userId, trx)
    )
    return serialize(result)
  }
}
