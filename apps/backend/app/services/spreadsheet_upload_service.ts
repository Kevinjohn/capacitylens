import type { HttpContext } from '@adonisjs/core/http'
import { UploadGuard, type CustomFormatRule } from '@kevinjohn/adonisjs-upload-guard'
import { CSV_MAX_BYTES, type CsvImportEntity } from '@capacitylens/shared/data/csvImport'
import uploadGuardConfig from '#config/upload_guard'
import {
  csvImportCompanyParamsValidator,
  multipartApplyFieldsValidator,
  multipartPreviewFieldsValidator,
} from '#validators/csv_import'

const XLSX_FORMAT: CustomFormatRule = {
  kind: 'custom',
  label: 'xlsx',
  verify: (sample) =>
    sample.byteLength >= 4 &&
    sample[0] === 0x50 &&
    sample[1] === 0x4b &&
    sample[2] === 0x03 &&
    sample[3] === 0x04,
}

const SPREADSHEET_UPLOAD_RULES = {
  field: 'file',
  maxBytes: CSV_MAX_BYTES,
  maxTotalBytes: CSV_MAX_BYTES + 64 * 1024,
  allowedFormats: ['csv-utf8', XLSX_FORMAT] as const,
  allowedExtensions: ['csv', 'xlsx'] as const,
  maxFields: 4,
  maxFieldBytes: 256,
}

const uploadGuard = new UploadGuard(uploadGuardConfig)

/** Reports whether the incoming HTTP `Content-Type` header is `multipart/form-data`. */
export function isMultipartContentType(contentType: string | undefined): boolean {
  if (!contentType) return false
  return contentType.split(';', 1)[0].trim().toLowerCase() === 'multipart/form-data'
}

/** Reads and validates a guarded multipart spreadsheet upload for preview or apply. */
export class SpreadsheetUploadService {
  async readCompanyIdParam(request: HttpContext['request']): Promise<string> {
    const { params } = await csvImportCompanyParamsValidator.validate({
      params: request.params(),
    })
    return params.companyId
  }

  async readPreviewUpload(
    request: HttpContext['request']
  ): Promise<{ entity: CsvImportEntity; source: Buffer }> {
    const upload = await uploadGuard.readSingle(request.request, SPREADSHEET_UPLOAD_RULES)
    const { entity } = await multipartPreviewFieldsValidator.validate(upload.fields)
    return { entity, source: upload.content }
  }

  async readApplyUpload(
    request: HttpContext['request']
  ): Promise<{ entity: CsvImportEntity; source: Buffer; baseRevision: number }> {
    const upload = await uploadGuard.readSingle(request.request, SPREADSHEET_UPLOAD_RULES)
    const { entity, baseRevision } = await multipartApplyFieldsValidator.validate(upload.fields)
    return { entity, source: upload.content, baseRevision }
  }
}
