import {
  COMPANY_EXPORT_FORMAT,
  COMPANY_EXPORT_SCHEMA_VERSION,
} from '@capacitylens/shared/data/companyExport'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { createEmptyAppData, SCOPED_KEYS } from '@capacitylens/shared/types/entities'
import type { AppData } from '@capacitylens/shared/types/entities'
import { makeCompany, makeResource } from './fixtures'

/** Minimal two-company fixture data for browser import/export tests. */
export function seedTestCompanies(): AppData {
  const ts = '2026-05-01T00:00:00.000Z'
  return {
    ...createEmptyAppData(),
    companies: [
      makeCompany({ id: 'a-studio', name: 'Wayne Enterprises' }),
      makeCompany({ id: 'a-loft', name: 'Daily Planet' }),
    ],
    clients: [buildInternalClient('a-studio', ts), buildInternalClient('a-loft', ts)],
    resources: [
      makeResource({ id: 'r-studio-1', companyId: 'a-studio', name: 'Bruce Wayne' }),
      makeResource({ id: 'r-loft-1', companyId: 'a-loft', name: 'Clark Kent' }),
    ],
  }
}

/** The fixture data of one company. The browser no longer validates documents, so neither does this. */
export function companySeed(companyId: string): AppData {
  const data = seedTestCompanies()
  const company: Record<string, unknown[]> = {
    companies: data.companies.filter((row) => row.id === companyId),
  }
  for (const key of SCOPED_KEYS) {
    const rows: { companyId: string }[] = data[key]
    company[key] = rows.filter((row) => row.companyId === companyId)
  }
  return company as unknown as AppData
}

/** One company's fixture data wrapped as a full transfer document. */
export function companyExport(companyId: string) {
  return {
    format: COMPANY_EXPORT_FORMAT,
    schemaVersion: COMPANY_EXPORT_SCHEMA_VERSION,
    completeness: 'full',
    data: companySeed(companyId),
  }
}
