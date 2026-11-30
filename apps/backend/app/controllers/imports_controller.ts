import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { applyImportValidator } from '#validators/import'
import { CompanyImportService } from '#services/company_import_service'

/** Imports a company export after a password confirmation. */
@inject()
export default class ImportsController {
  #currentActor: CurrentActorService
  #companyImports: CompanyImportService

  constructor(currentActor: CurrentActorService, companyImports: CompanyImportService) {
    this.#currentActor = currentActor
    this.#companyImports = companyImports
  }

  async store({ auth, request, response, serialize }: HttpContext) {
    const body = await request.validateUsing(applyImportValidator)
    const { companyId, baseRevision, confirmationId = '' } = body
    const document = this.#companyImports.parseRequestDocument(body.document)
    if (!document) {
      return response.badRequest({
        errors: [{ code: 'E_INVALID_IMPORT', message: 'Invalid beta import request.' }],
      })
    }
    const result = await this.#currentActor.withActor(auth, (_actor, trx) =>
      this.#companyImports.applyConfirmedImport(trx, this.#currentActor.requireKitContext(trx), {
        companyId,
        baseRevision,
        confirmationId,
        document,
      })
    )
    return serialize(result)
  }
}
