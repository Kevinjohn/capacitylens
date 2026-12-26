import type { Route } from '@capacitylens/backend/registry'
import { requestApi } from '@/api/queryClient'
import type { ApiResult } from '@/api/queryClient'
import { API_BULK_TIMEOUT_MS } from '@/api/fetchApi'
import { m } from '@/i18n'
import { isRecord } from '@capacitylens/shared/lib/isRecord'
import { SCOPED_KEYS } from '@capacitylens/shared/types/entities'
import type { ScopedEntityKey, SupportedLanguage } from '@capacitylens/shared/types/entities'

/** What the server reports about a transfer document it would import into one company. */
export type ImportPreviewSummary = Route.Response<'api.import_previews.store'>['data']

/** The confirmed import of one transfer document into one company. */
export type ApplyImportInput = Route.Body<'api.imports.store'>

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
}
