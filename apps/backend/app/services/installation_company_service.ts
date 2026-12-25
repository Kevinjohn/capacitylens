// Installation-wide company and identity counts. Callers that need to know whether setup has
// happened yet, or whether there is a single unambiguous installation company, read through here
// (except the User model's first-identity hook, which reads the company table directly).

import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import MultipleCompaniesException from '#exceptions/multiple_companies_exception'
import Company from '#models/company'
import User from '#models/user'

/** The installation's company and identity counts, read through the caller's client when given. */
export class InstallationCompanyService {
  /** Whether the installation holds more than one company. */
  async hasMultipleCompanies(client?: QueryClientContract): Promise<boolean> {
    const rows = await Company.query({ client }).select('id').limit(2)
    return rows.length > 1
  }

  /** Whether first-company setup has not happened yet. */
  async hasNoCompany(client?: QueryClientContract): Promise<boolean> {
    return !(await Company.query({ client }).select('id').first())
  }

  /**
   * The sole company's id when the installation holds one, or null when zero or multiple exist.
   */
  async getSoleCompanyId(client?: QueryClientContract): Promise<string | null> {
    const rows = await Company.query({ client }).select('id').limit(2)
    return rows.length === 1 && rows[0] ? String(rows[0].id) : null
  }

  /**
   * The installation's sole company, or null before first setup.
   * @throws MultipleCompaniesException 409 `E_MULTIPLE_COMPANIES` when more than one company exists.
   */
  async getInstallationCompanyId(client?: QueryClientContract): Promise<string | null> {
    const rows = await Company.query({ client }).select('id').limit(2)
    if (rows.length > 1) {
      throw new MultipleCompaniesException()
    }
    return rows[0] ? String(rows[0].id) : null
  }

  /** The installation's sole company and its name, both null before first setup. */
  async getInstallationCompany(client?: QueryClientContract) {
    const companyId = await this.getInstallationCompanyId(client)
    const company = companyId
      ? await Company.query({ client }).where('id', companyId).select('name').first()
      : null
    return { companyId, companyName: company?.name ?? null }
  }

  /** Whether any identity exists yet; before the first one, sign-in offers setup instead. */
  async hasAnyIdentity(client?: QueryClientContract): Promise<boolean> {
    return Boolean(await User.query({ client }).select('id').first())
  }
}
