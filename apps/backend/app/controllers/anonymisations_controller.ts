import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import passwordConfirmations from '@kevinjohn/adonisjs-confirm-action-with-password/services/main'
import ForbiddenException from '#exceptions/forbidden_exception'
import NotFoundException from '#exceptions/not_found_exception'
import { AnonymisationService } from '#services/anonymisation_service'
import { AuthorizationService } from '#services/auth/authorization_service'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { PasswordConfirmationService } from '#services/auth/password_confirmation_service'
import { anonymiseCompanyValidator, anonymiseResourceValidator } from '#validators/anonymisation'

/** Anonymises every person in a company or one individual resource. */
@inject()
export default class AnonymisationsController {
  #currentActor: CurrentActorService
  #authorization: AuthorizationService
  #passwordConfirmationRules: PasswordConfirmationService
  #anonymisations: AnonymisationService

  constructor(
    currentActor: CurrentActorService,
    authorization: AuthorizationService,
    passwordConfirmationRules: PasswordConfirmationService,
    anonymisations: AnonymisationService
  ) {
    this.#currentActor = currentActor
    this.#authorization = authorization
    this.#passwordConfirmationRules = passwordConfirmationRules
    this.#anonymisations = anonymisations
  }

  /** Anonymises every person in the company after a password confirmation. */
  async storeCompany({ signIn, request, response }: HttpContext) {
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

  /** Anonymises one person. */
  async storeResource({ signIn, request, response }: HttpContext) {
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
    if (applied === 'forbidden') throw new ForbiddenException()
    if (!applied) throw new NotFoundException('Not found.')
    return response.noContent()
  }
}
