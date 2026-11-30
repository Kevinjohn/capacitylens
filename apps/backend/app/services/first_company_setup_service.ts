import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import access from '#config/access_control'
import { InstallationCompanyService } from '#services/installation_company_service'
import User from '#models/user'

/** Whether first-company setup is open. */
@inject()
export class FirstCompanySetupService {
  #installationCompany: InstallationCompanyService

  constructor(installationCompany: InstallationCompanyService) {
    this.#installationCompany = installationCompany
  }

  /** Only the sole native user can claim an entirely uninitialised installation. */
  async isFirstCompanySetupRequired(userId: string, connection: TransactionClientContract) {
    const users = await User.query({ client: connection }).select('id').limit(2)
    return (
      users.length === 1 &&
      String(users[0]?.id) === userId &&
      (await this.#installationCompany.hasNoCompany(connection)) &&
      !(await connection.from(access.config.membershipsTable).select('id').first())
    )
  }
}
