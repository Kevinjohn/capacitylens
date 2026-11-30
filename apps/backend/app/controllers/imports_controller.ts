import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { applyImportValidator } from '#validators/import'
import { CompanyImportService } from '#services/company_import_service'
import InvalidImportException from '#exceptions/invalid_import_exception'

/** Imports a company export after a password confirmation. */
@inject()
export default class ImportsController {
  #currentActor: CurrentActorService
  #companyImports: CompanyImportService

  constructor(currentActor: CurrentActorService, companyImports: CompanyImportService) {
    this.#currentActor = currentActor
    this.#companyImports = companyImports
  }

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
