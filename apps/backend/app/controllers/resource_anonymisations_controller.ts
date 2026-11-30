import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { anonymiseResourceValidator } from '#validators/anonymisation'
import { AuthorizationService } from '#services/auth/authorization_service'
import { AnonymisationService } from '#services/anonymisation_service'

/** Anonymises one person. */
@inject()
export default class ResourceAnonymisationsController {
  #currentActor: CurrentActorService
  #authorization: AuthorizationService
  #anonymisations: AnonymisationService

  constructor(
    currentActor: CurrentActorService,
    authorization: AuthorizationService,
    anonymisations: AnonymisationService
  ) {
    this.#currentActor = currentActor
    this.#authorization = authorization
    this.#anonymisations = anonymisations
  }

  async store({ signIn, request, response }: HttpContext) {
    const { params } = await request.validateUsing(anonymiseResourceValidator)
    const { companyId, id } = params
    const applied = await this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
      if (actor.masqueradeContext?.isMasquerading) return 'forbidden'
      await this.#authorization.assertCompanyPermission(companyId, 'resources:anonymise', {
        actor,
        trx,
      })
      return this.#anonymisations.anonymiseResources(trx, companyId, actor.userId, id)
    })
    if (applied === 'forbidden') {
      return response.forbidden({ errors: [{ code: 'E_FORBIDDEN', message: 'Forbidden.' }] })
    }
    if (!applied) {
      return response.notFound({ errors: [{ code: 'E_NOT_FOUND', message: 'Not found.' }] })
    }
    return response.noContent()
  }
}
