import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import access from '#config/access_control'
import { isRole } from '@capacitylens/shared/account/types'
import { AccessGrantService } from '#services/auth/access_grant_service'
import { InstallationCompanyService } from '#services/installation_company_service'

/** The companies a user may enter, with the role and access grant they hold in each. */
@inject()
export class CompanyDirectoryService {
  #installationCompany: InstallationCompanyService
  #accessGrant: AccessGrantService

  constructor(installationCompany: InstallationCompanyService, accessGrant: AccessGrantService) {
    this.#installationCompany = installationCompany
    this.#accessGrant = accessGrant
  }

  /**
   * The user's active companies by name, or null while the installation holds more than one
   * company, which accounts do not support.
   */
  async listEnterableCompanies(userId: string, trx: TransactionClientContract) {
    if (await this.#installationCompany.hasMultipleCompanies(trx)) return null
    const rows = await trx
      .from(`${access.config.membershipsTable} as member`)
      .innerJoin('companies as company', 'company.id', 'member.scope_id')
      .where({ 'member.user_id': userId, 'member.status': 'active' })
      .select('company.id', 'company.name', 'member.role')
    return rows
      .sort((left, right) => String(left.name).localeCompare(String(right.name)))
      .map((row) => ({
        id: row.id,
        name: row.name,
        role: row.role,
        ...(isRole(row.role)
          ? this.#accessGrant.buildAccessGrant(row.role, false)
          : { permissions: [], canSeePrivateNames: false, canSeeTimeOffNote: false }),
      }))
  }
}
