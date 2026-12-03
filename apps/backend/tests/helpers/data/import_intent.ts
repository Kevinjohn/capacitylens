import app from '@adonisjs/core/services/app'
import type { CompanyExport } from '@capacitylens/shared/data/companyExport'
import { CompanyImportService } from '#services/company_import_service'

/** The intent a password confirmation binds to import this document over this revision. */
export async function importIntent(baseRevision: number, document: CompanyExport) {
  const imports = await app.container.make(CompanyImportService)
  return { baseRevision, documentDigest: imports.digestDocument(document) }
}
