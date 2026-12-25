import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { AuthorizationService } from '#services/auth/authorization_service'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { CsvImportService } from '#services/csv_import_service'
import { applyCsvImportValidator } from '#validators/csv_import'

/** Applies a validated additive CSV import of people, clients or projects. */
@inject()
export default class CsvImportsController {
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
    const { params, entity, csv, baseRevision } =
      await request.validateUsing(applyCsvImportValidator)
    const { companyId } = params
    const result = await this.#currentActor.withActor(signIn, async (context) => {
      const { actorId, role } = await this.#authorization.assertCompanyPermission(
        companyId,
        'planning:write',
        context
      )
      return this.#csvImports.applyCsvImport(context.trx, {
        companyId,
        entity,
        csv,
        baseRevision,
        actorId,
        role,
      })
    })
    return serialize(result)
  }
}
