import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import passwordConfirmations from '@kevinjohn/adonisjs-confirm-action-with-password/services/main'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { PasswordConfirmationService } from '#services/auth/password_confirmation_service'
import { CompanyLanguageService } from '#services/company_language_service'
import { updateCompanyLanguageValidator } from '#validators/company_language'

/** Updates the company language after an Owner confirms their password. */
@inject()
export default class CompanyLanguageController {
  #currentActor: CurrentActorService
  #passwordConfirmationRules: PasswordConfirmationService
  #companyLanguage: CompanyLanguageService

  constructor(
    currentActor: CurrentActorService,
    passwordConfirmationRules: PasswordConfirmationService,
    companyLanguage: CompanyLanguageService
  ) {
    this.#currentActor = currentActor
    this.#passwordConfirmationRules = passwordConfirmationRules
    this.#companyLanguage = companyLanguage
  }

  async update({ signIn, request, response }: HttpContext) {
    const body = await request.validateUsing(updateCompanyLanguageValidator)
    const { companyId } = body.params
    await this.#currentActor.withActor(signIn, async (context) => {
      const { trx, kitContext } = context
      const actor = await this.#passwordConfirmationRules.requirePasswordConfirmationActor(
        companyId,
        context,
        'change-language'
      )
      await passwordConfirmations.consume(kitContext, {
        confirmationId: body.confirmationId,
        operation: 'change-language',
        scope: companyId,
        intent: { language: body.language },
      })
      await this.#companyLanguage.updateLanguage(trx, companyId, actor.userId, body.language)
    })
    return response.noContent()
  }
}
