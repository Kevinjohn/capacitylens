import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { AuthorizationService } from '#services/auth/authorization_service'
import { CurrentActorService } from '#services/auth/current_actor_service'
import { CsvImportService } from '#services/csv_import_service'
import {
  SpreadsheetUploadService,
  isMultipartContentType,
} from '#services/spreadsheet_upload_service'
import { applyCsvImportValidator } from '#validators/csv_import'

/** Applies a validated additive CSV or Excel (.xlsx) import of people, clients or projects. */
@inject()
export default class CsvImportsController {
  #currentActor: CurrentActorService
  #authorization: AuthorizationService
  #csvImports: CsvImportService
  #uploads: SpreadsheetUploadService

  constructor(
    currentActor: CurrentActorService,
    authorization: AuthorizationService,
    csvImports: CsvImportService,
    uploads: SpreadsheetUploadService
  ) {
    this.#currentActor = currentActor
    this.#authorization = authorization
    this.#csvImports = csvImports
    this.#uploads = uploads
  }

  async store(ctx: HttpContext) {
    const { signIn, request, serialize } = ctx
    if (isMultipartContentType(request.header('content-type'))) {
      const companyId = await this.#uploads.readCompanyIdParam(ctx)
      // Authorize before reading any multipart bytes, keeping the DB transaction closed during I/O.
      await this.#currentActor.withActor(signIn, async (context) => {
        await this.#authorization.assertCompanyPermission(companyId, 'planning:write', context)
      })
      const { entity, source, baseRevision } = await this.#uploads.readApplyUpload(ctx)
      const result = await this.#currentActor.withActor(signIn, async (context) => {
        const { actorId, role } = await this.#authorization.assertCompanyPermission(
          companyId,
          'planning:write',
          context
        )
        return this.#csvImports.applyCsvImport(context.trx, {
          companyId,
          entity,
          source,
          baseRevision,
          actorId,
          role,
        })
      })
      return serialize(result)
    }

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
        source: csv,
        baseRevision,
        actorId,
        role,
      })
    })
    return serialize(result)
  }
}
