import vine from '@vinejs/vine'
import { CSV_IMPORT_ENTITIES } from '@capacitylens/shared/data/csvImport'
import { REQUEST_CONTEXT_FIELDS, allowedFields, companyIdParam } from '#validators/request_rules'

/** Validates a CSV dry-run preview request for one company and entity kind. */
export const previewCsvImportValidator = vine.create(
  vine
    .object({
      params: vine.object({ companyId: companyIdParam() }),
      entity: vine.enum(CSV_IMPORT_ENTITIES),
      csv: vine.string().minLength(1),
    })
    .use(allowedFields({ fields: ['entity', 'csv', ...REQUEST_CONTEXT_FIELDS] }))
)

/** Validates a CSV import apply request bound to the previewed company revision. */
export const applyCsvImportValidator = vine.create(
  vine
    .object({
      params: vine.object({ companyId: companyIdParam() }),
      entity: vine.enum(CSV_IMPORT_ENTITIES),
      csv: vine.string().minLength(1),
      baseRevision: vine
        .number({ strict: true })
        .withoutDecimals()
        .min(0)
        .max(Number.MAX_SAFE_INTEGER),
    })
    .use(allowedFields({ fields: ['entity', 'csv', 'baseRevision', ...REQUEST_CONTEXT_FIELDS] }))
)
