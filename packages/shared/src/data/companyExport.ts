import type { AppData } from '../types/entities.js'

/** Stable identifier for the beta-native export format. */
export const COMPANY_EXPORT_FORMAT = 'capacitylens-beta' as const

/** Beta export schema version, independent of the database schema. */
export const COMPANY_EXPORT_SCHEMA_VERSION = 2 as const

export interface CompanyExport {
  format: typeof COMPANY_EXPORT_FORMAT
  schemaVersion: typeof COMPANY_EXPORT_SCHEMA_VERSION
  completeness: 'full' | 'redacted'
  data: AppData
}

/** The destination facts needed to validate imported scheduling rows. */
export interface CompanyImportContext {
  companyId: string
  memberResourceLinks: readonly { memberId: string; resourceId: string }[]
}

/** A validated full import, ready for an atomic company replacement. */
export interface PreparedCompanyImport {
  data: AppData
  imported: number
}
