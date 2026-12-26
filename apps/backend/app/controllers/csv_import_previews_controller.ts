import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { AuthorizationService } from '#services/auth/authorization_service'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { CsvImportService } from '#services/csv_import_service'
import { previewCsvImportValidator } from '#validators/csv_import'

/** Previews which rows an additive CSV import would add, skip or reject. */
@inject()
export default class CsvImportPreviewsController {
  #currentActor: CurrentActorService
  #authorization: AuthorizationService
  #csvImports: CsvImportService

  constructor(
    currentActor: CurrentActorService,
    authorization: AuthorizationService,
    csvImports: CsvImportService
  ) {
    this.#currentActor = currentActor
    this.#authorization = authorization
    this.#csvImports = csvImports
  }

  async store({ signIn, request, serialize }: HttpContext) {
    const { params, entity, csv } = await request.validateUsing(previewCsvImportValidator)
    const { companyId } = params
    const result = await this.#currentActor.withActor(signIn, async (context) => {
      const { role } = await this.#authorization.assertCompanyPermission(
        companyId,
        'planning:write',
        context
      )
      return this.#csvImports.previewCsvImport(context.trx, { companyId, entity, csv, role })
    })
    return serialize(result)
  }
}
