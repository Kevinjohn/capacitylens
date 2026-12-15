import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { PasswordConfirmationService } from '#services/auth/password_confirmation_service'
import { applyImportValidator, previewImportValidator } from '#validators/import'
import { CompanyImportService } from '#services/company_import_service'
import InvalidImportException from '#exceptions/invalid_import_exception'

/** Previews and applies whole-company export imports. */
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

  /** Previews what importing a company export would change. */
  async preview({ signIn, request, serialize }: HttpContext) {
    const body = await request.validateUsing(previewImportValidator)
    const companyId = body.companyId
    // The preview names why a document is refused, so the browser never validates it itself.
    const document = this.#companyImports.readRequestDocument(body.document)
    const result = await this.#currentActor.withActor(signIn, async ({ actor, trx }) => {
      await this.#passwordConfirmationRules.requirePasswordConfirmationActor(
        companyId,
        { actor, trx },
        'import'
      )
      return this.#companyImports.previewCompanyImport(trx, companyId, document)
    })
    return serialize(result)
  }

  /** Imports a company export after a password confirmation. */
  async store({ signIn, request, serialize }: HttpContext) {
    const body = await request.validateUsing(applyImportValidator)
    const { companyId, baseRevision, confirmationId = '' } = body
    const document = this.#companyImports.parseRequestDocument(body.document)
    if (!document) throw new InvalidImportException()
    const result = await this.#currentActor.withActor(signIn, (context) =>
      this.#companyImports.applyConfirmedImport(context, {
        companyId,
        baseRevision,
        confirmationId,
        document,
      })
    )
    return serialize(result)
  }
}
