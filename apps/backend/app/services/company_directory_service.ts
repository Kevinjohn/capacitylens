import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import access from '#config/access_control'
import { isRole } from '@capacitylens/shared/account/types'
import { buildAccessGrant } from '#services/auth/access_grant'

/** The companies a user may enter, with the role and access grant they hold in each. */
export class CompanyDirectoryService {
  /** The user's active companies ordered by name. */
  async listEnterableCompanies(userId: string, trx: TransactionClientContract) {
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
          ? buildAccessGrant(row.role, false)
          : { permissions: [], canSeePrivateNames: false, canSeeTimeOffNote: false }),
      }))
  }
}
