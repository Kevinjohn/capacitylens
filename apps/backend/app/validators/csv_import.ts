import vine from '@vinejs/vine'
import { CSV_IMPORT_ENTITIES } from '@capacitylens/shared/data/csvImport'
import { REQUEST_CONTEXT_FIELDS, allowedFields, companyIdParam } from '#validators/request_rules'

const NON_NEGATIVE_INT_STRING = /^(0|[1-9]\d*)$/

const safeNonNegativeIntString = vine.createRule((value, _options, field) => {
  if (typeof value !== 'string' || !NON_NEGATIVE_INT_STRING.test(value)) {
    field.report('Invalid baseRevision.', 'safeInteger', field)
    return
  }
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    field.report('Invalid baseRevision.', 'safeInteger', field)
  }
})

/** Validates only the route `companyId` parameter before reading a multipart upload stream. */
export const csvImportCompanyParamsValidator = vine.create(
  vine.object({
    params: vine.object({ companyId: companyIdParam() }),
  })
)

/** Validates a JSON CSV dry-run preview request for one company and entity kind. */
export const previewCsvImportValidator = vine.create(
  vine
    .object({
      params: vine.object({ companyId: companyIdParam() }),
      entity: vine.enum(CSV_IMPORT_ENTITIES),
      csv: vine.string().minLength(1),
    })
    .use(allowedFields({ fields: ['entity', 'csv', ...REQUEST_CONTEXT_FIELDS] }))
)

/** Validates a JSON CSV import apply request bound to the previewed company revision. */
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

/** Validates scalar form fields accompanying a multipart spreadsheet preview upload. */
export const multipartPreviewFieldsValidator = vine.create(
  vine
    .object({
      entity: vine.enum(CSV_IMPORT_ENTITIES),
    })
    .use(allowedFields({ fields: ['entity'] }))
)

/** Validates scalar form fields accompanying a multipart spreadsheet apply upload. */
export const multipartApplyFieldsValidator = vine.create(
  vine
    .object({
      entity: vine.enum(CSV_IMPORT_ENTITIES),
      baseRevision: vine
        .string()
        .use(safeNonNegativeIntString())
        .transform((value) => Number(value)),
    })
    .use(allowedFields({ fields: ['entity', 'baseRevision'] }))
)
