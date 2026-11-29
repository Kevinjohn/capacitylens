import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { FIXTURE_COMPANY } from '@capacitylens/shared/data/fixtures'
import type { AppData } from '@capacitylens/shared/types/entities'
import { buildExampleCompany } from '#services/example_company'

// The example company's specs build it for one company on a fixed Wednesday.

export const EXAMPLE_COMPANY_ID = 'a-example'
export const EXAMPLE_NOW = '2031-09-17T10:00:00.000Z'
/** A Wednesday; its Monday-start week begins on the 15th. */
export const EXAMPLE_WEDNESDAY = '2031-09-17'

/** The example company's rows for {@link EXAMPLE_COMPANY_ID}, built on {@link EXAMPLE_WEDNESDAY}. */
export const buildExample = (overrides: Partial<Parameters<typeof buildExampleCompany>[0]> = {}) =>
  buildExampleCompany({
    companyId: EXAMPLE_COMPANY_ID,
    referenceDate: EXAMPLE_WEDNESDAY,
    now: EXAMPLE_NOW,
    ...overrides,
  })

/** The example company as a whole company: its own company row and Internal client, no closures. */
export const buildExampleCompanyData = (): AppData => {
  const example = buildExample()
  return {
    ...example,
    companies: [
      {
        ...FIXTURE_COMPANY,
        id: EXAMPLE_COMPANY_ID,
        createdAt: EXAMPLE_NOW,
        updatedAt: EXAMPLE_NOW,
      },
    ],
    clients: [buildInternalClient(EXAMPLE_COMPANY_ID, EXAMPLE_NOW), ...example.clients],
    closures: [],
  }
}
