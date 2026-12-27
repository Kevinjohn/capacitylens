import type { Route } from '@capacitylens/backend/registry'
import { isCsvImportEntity } from '@capacitylens/shared/data/csvImport'
import type { CsvImportEntity } from '@capacitylens/shared/data/csvImport'
import { requestApi } from '@/api/queryClient'
import type { ApiResult } from '@/api/queryClient'
import { API_BULK_TIMEOUT_MS, fetchApi } from '@/api/fetchApi'
import { unreadableFailure, UnreadableResponseError } from '@/api/productHttpError'
import { m } from '@/i18n'
import { extractApiErrorMessage } from '@/lib/readApiError'
import { readHttpError } from '@capacitylens/shared/api/httpErrors'
import { isRecord } from '@capacitylens/shared/lib/isRecord'
import { SCOPED_KEYS } from '@capacitylens/shared/types/entities'
import type { ScopedEntityKey, SupportedLanguage } from '@capacitylens/shared/types/entities'

/** What the server reports about a transfer document it would import into one company. */
export type ImportPreviewSummary = Route.Response<'api.import_previews.store'>['data']

/** The confirmed import of one transfer document into one company. */
export type ApplyImportInput = Route.Body<'api.imports.store'>

/** What the server reports about an additive CSV import dry-run preview. */
export type CsvImportPreviewSummary = Route.Response<'api.csv_import_previews.store'>['data']

/** The body of a committed additive CSV import. */
export type CsvImportReply = Route.Response<'api.csv_imports.store'>

/**
 * The counts a committed import reports. `imported` is null for an off-spec success body; the
 * company was still replaced. `unchanged` is the server saying nothing changed; `changed` says
 * whether the page needs a fresh read.
 */
export interface ImportSummary {
  imported: number | null
  skipped: number
  unchanged: boolean
  changed: boolean
}

const parseCount = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null

async function postMultipartApi<Data>(
  url: string,
  body: FormData,
  timeoutMs: number
): Promise<ApiResult<Data>> {
  const response = await fetchApi(
    url,
    {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json' },
      body,
    },
    timeoutMs
  )
  let rawText: string
  try {
    rawText = await response.text()
  } catch {
    if (!response.ok) return { ok: false, failure: unreadableFailure(response.status) }
    throw new UnreadableResponseError(response.status)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText) as unknown
  } catch {
    if (!response.ok) return { ok: false, failure: unreadableFailure(response.status) }
    throw new UnreadableResponseError(response.status)
  }
  if (!response.ok) {
    const entry = readHttpError(parsed, '')
    return {
      ok: false,
      failure: {
        ...entry,
        status: response.status,
        code: entry.code,
        message: extractApiErrorMessage(parsed),
        body: parsed,
      },
    }
  }
  return { ok: true, status: response.status, data: parsed as Data, headers: response.headers }
}

/** Input for previewing an additive CSV (JSON) or Excel `.xlsx` (multipart) import. */
export type CsvImportPreviewRequestInput =
  { entity: CsvImportEntity; csv: string } | { entity: CsvImportEntity; file: File }

/** Input for applying an additive CSV (JSON) or Excel `.xlsx` (multipart) import. */
export type CsvImportApplyRequestInput =
  | { entity: CsvImportEntity; csv: string; baseRevision: number }
  | { entity: CsvImportEntity; file: File; baseRevision: number }

/** The body of a committed import. */
export type ImportReply = Route.Response<'api.imports.store'>

/** Reads the summary of a committed import. */
export function readImportSummary(reply: ImportReply): ImportSummary {
  // An off-spec body is reported with the generic completion notice.
  const body: unknown = reply.data
  const imported = parseCount(isRecord(body) ? body.imported : undefined)
  const skipped = parseCount(isRecord(body) ? body.skipped : undefined) ?? 0
  const unchanged = isRecord(body) && body.changed === false
  const changed = imported === null || (!unchanged && imported > 0)
  return { imported, skipped, unchanged, changed }
}

/**
 * Requests that read or replace a whole company's data. The replacement senders return the
 * answer for `runSuspendedReplacement`, whose outcome is what screens render.
 */
export const companyDataRequests = {
  /**
   * Asks the server to validate a transfer document and describe the import: the destination
   * revision it would replace, the document's company name and its rows per scoped table.
   *
   * @throws An `Error` whose message is safe to show when the server refuses the document or
   *   answers off-spec.
   */
  async readImportPreview(companyId: string, document: unknown): Promise<ImportPreviewSummary> {
    // The preview carries the whole document, so it has the bulk deadline, as the import does.
    const reply = await requestApi(
      'api.import_previews.store',
      { body: { companyId, document } },
      API_BULK_TIMEOUT_MS
    )
    if (!reply.ok) {
      throw new Error(
        reply.failure.message ?? m.data_import_failed({ status: reply.failure.status })
      )
    }
    const result: unknown = reply.data.data
    const counts = isRecord(result) && isRecord(result.counts) ? result.counts : null
    if (
      !isRecord(result) ||
      !Number.isSafeInteger(result.baseRevision) ||
      typeof result.documentDigest !== 'string' ||
      parseCount(result.imported) === null ||
      typeof result.changed !== 'boolean' ||
      typeof result.companyName !== 'string' ||
      !counts ||
      SCOPED_KEYS.some((key) => parseCount(counts[key]) === null)
    ) {
      throw new Error(m.data_import_failed({ status: 0 }))
    }
    // These casts are sound because each value was just checked.
    return {
      baseRevision: result.baseRevision as number,
      documentDigest: result.documentDigest,
      imported: result.imported as number,
      changed: result.changed,
      companyName: result.companyName,
      counts: Object.fromEntries(SCOPED_KEYS.map((key) => [key, counts[key]])) as Record<
        ScopedEntityKey,
        number
      >,
    }
  },

  /** Sends a confirmed whole-company import. */
  applyImport(body: ApplyImportInput): Promise<ApiResult<ImportReply>> {
    return requestApi('api.imports.store', { body }, API_BULK_TIMEOUT_MS)
  },

  /** Sends the password-confirmed anonymisation of every person in one company. */
  anonymiseCompanyPeople(companyId: string, confirmationId: string) {
    return requestApi(
      'api.company_anonymisations.store',
      { params: { companyId }, body: { confirmationId } },
      API_BULK_TIMEOUT_MS
    )
  },

  /** Sends the anonymisation of one person resource. */
  anonymiseResource(companyId: string, resourceId: string) {
    return requestApi(
      'api.resource_anonymisations.store',
      { params: { companyId, id: resourceId } },
      API_BULK_TIMEOUT_MS
    )
  },

  /** Sends the password-confirmed company language update. */
  updateCompanyLanguage(companyId: string, language: SupportedLanguage, confirmationId: string) {
    return requestApi('api.company_language.update', {
      params: { companyId },
      body: { language, confirmationId },
    })
  },

  /** Adds the small example company to an empty company. Not idempotent: a second call is refused. */
  addExampleData(companyId: string) {
    return requestApi('api.example_data.store', { params: { companyId } })
  },

  /**
   * Asks the server to validate a UTF-8 CSV payload or Excel `.xlsx` upload without changing
   * company data and return row-by-row create, skip and error outcomes.
   *
   * @throws An `Error` with a safe display message when the server refuses the file or answers off-spec.
   */
  async readCsvImportPreview(
    companyId: string,
    input: CsvImportPreviewRequestInput
  ): Promise<CsvImportPreviewSummary> {
    let reply: ApiResult<{ data: unknown }>
    if ('file' in input) {
      const formData = new FormData()
      formData.append('entity', input.entity)
      formData.append('file', input.file, input.file.name)
      reply = await postMultipartApi<{ data: unknown }>(
        `/api/v1/companies/${encodeURIComponent(companyId)}/csv-imports/preview`,
        formData,
        API_BULK_TIMEOUT_MS
      )
    } else {
      reply = await requestApi(
        'api.csv_import_previews.store',
        { params: { companyId }, body: input },
        API_BULK_TIMEOUT_MS
      )
    }
    if (!reply.ok) {
      throw new Error(reply.failure.message ?? m.data_csv_failed({ status: reply.failure.status }))
    }
    const result: unknown = reply.data.data
    const counts = isRecord(result) && isRecord(result.counts) ? result.counts : null
    const createCount = counts ? parseCount(counts.create) : null
    const skipCount = counts ? parseCount(counts.skip) : null
    const errorCount = counts ? parseCount(counts.error) : null
    const disciplinesCount = counts ? parseCount(counts.disciplines) : null
    const totalRows = isRecord(result) ? parseCount(result.totalRows) : null
    if (
      !isRecord(result) ||
      !isCsvImportEntity(result.entity) ||
      typeof result.baseRevision !== 'number' ||
      !Number.isSafeInteger(result.baseRevision) ||
      totalRows === null ||
      createCount === null ||
      skipCount === null ||
      errorCount === null ||
      disciplinesCount === null ||
      !Array.isArray(result.rows) ||
      !Array.isArray(result.ignoredHeaders) ||
      !result.ignoredHeaders.every((header) => typeof header === 'string')
    ) {
      throw new Error(m.data_csv_failed({ status: 0 }))
    }
    const rows: CsvImportPreviewSummary['rows'] = []
    for (const entry of result.rows) {
      if (
        !isRecord(entry) ||
        typeof entry.rowNumber !== 'number' ||
        !Number.isSafeInteger(entry.rowNumber) ||
        typeof entry.label !== 'string' ||
        (entry.outcome !== 'create' && entry.outcome !== 'skip' && entry.outcome !== 'error') ||
        (entry.reason !== null && typeof entry.reason !== 'string')
      ) {
        throw new Error(m.data_csv_failed({ status: 0 }))
      }
      rows.push({
        rowNumber: entry.rowNumber,
        label: entry.label,
        outcome: entry.outcome,
        reason: entry.reason,
      })
    }
    return {
      entity: result.entity,
      baseRevision: result.baseRevision,
      totalRows,
      counts: {
        create: createCount,
        skip: skipCount,
        error: errorCount,
        disciplines: disciplinesCount,
      },
      ignoredHeaders: result.ignoredHeaders,
      rows,
    }
  },

  /** Applies a validated additive CSV or Excel `.xlsx` import bound to the previewed planning revision. */
  applyCsvImport(
    companyId: string,
    body: CsvImportApplyRequestInput
  ): Promise<ApiResult<CsvImportReply>> {
    if ('file' in body) {
      const formData = new FormData()
      formData.append('entity', body.entity)
      formData.append('baseRevision', String(body.baseRevision))
      formData.append('file', body.file, body.file.name)
      return postMultipartApi<CsvImportReply>(
        `/api/v1/companies/${encodeURIComponent(companyId)}/csv-imports`,
        formData,
        API_BULK_TIMEOUT_MS
      )
    }
    return requestApi('api.csv_imports.store', { params: { companyId }, body }, API_BULK_TIMEOUT_MS)
  },
}
