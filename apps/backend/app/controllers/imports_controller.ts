import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { PasswordConfirmationService } from '#services/auth/password_confirmation_service'
import passwordConfirmations from '@kevinjohn/adonisjs-confirm-action-with-password/services/main'
import { applyImportValidator } from '#validators/import'
import { CompanyImportService } from '#services/company_import_service'

/** Imports a company export after a password confirmation. */
@inject()
export default class ImportsController {
  #currentActor: CurrentActorService
  #passwordConfirmationRules: PasswordConfirmationService
  #companyImports: CompanyImportService

  constructor(
    currentActor: CurrentActorService,
    passwordConfirmationRules: PasswordConfirmationService,
    companyImports: CompanyImportService
  ) {
    this.#currentActor = currentActor
    this.#passwordConfirmationRules = passwordConfirmationRules
    this.#companyImports = companyImports
  }

  async store({ signIn, request, response, serialize }: HttpContext) {
    const body = await request.validateUsing(applyImportValidator)
    const { companyId, baseRevision, confirmationId = '' } = body
    const document = this.#companyImports.parseRequestDocument(body.document)
    if (!document) {
      return response.badRequest({
        errors: [{ code: 'E_INVALID_IMPORT', message: 'Invalid beta import request.' }],
      })
    }
    const result = await this.#currentActor.withActor(signIn, async (context) => {
      const { trx, kitContext } = context
      const actor = await this.#passwordConfirmationRules.requirePasswordConfirmationActor(
        companyId,
        context,
        'import'
      )
      await passwordConfirmations.consume(kitContext, {
        confirmationId,
        operation: 'import',
        scope: companyId,
        intent: { baseRevision, document },
      })
      return this.#companyImports.applyCompanyImport(
        trx,
        companyId,
        document,
        baseRevision,
        actor.userId
      )
    })
    return serialize(result)
  }
}
