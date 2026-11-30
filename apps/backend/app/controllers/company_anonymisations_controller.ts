import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { PasswordConfirmationService } from '#services/auth/password_confirmation_service'
import passwordConfirmations from '@kevinjohn/adonisjs-confirm-action-with-password/services/main'
import { anonymiseCompanyValidator } from '#validators/anonymisation'
import { AnonymisationService } from '#services/anonymisation_service'

/** Anonymises every person in the company after a password confirmation. */
@inject()
export default class CompanyAnonymisationsController {
  #currentActor: CurrentActorService
  #passwordConfirmationRules: PasswordConfirmationService
  #anonymisations: AnonymisationService

  constructor(
    currentActor: CurrentActorService,
    passwordConfirmationRules: PasswordConfirmationService,
    anonymisations: AnonymisationService
  ) {
    this.#currentActor = currentActor
    this.#passwordConfirmationRules = passwordConfirmationRules
    this.#anonymisations = anonymisations
  }

  async store({ signIn, request, response }: HttpContext) {
    const body = await request.validateUsing(anonymiseCompanyValidator)
    const { companyId } = body.params
    await this.#currentActor.withActor(signIn, async (context) => {
      const { trx, kitContext } = context
      const actor = await this.#passwordConfirmationRules.requirePasswordConfirmationActor(
        companyId,
        context,
        'anonymise'
      )
      await passwordConfirmations.consume(kitContext, {
        confirmationId: body.confirmationId,
        operation: 'anonymise',
        scope: companyId,
        intent: {},
      })
      await this.#anonymisations.anonymiseResources(trx, companyId, actor.userId)
    })
    return response.noContent()
  }
}
