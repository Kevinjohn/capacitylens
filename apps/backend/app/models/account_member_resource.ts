import type { ISOTimestamp } from '@capacitylens/shared/types/entities'
import { isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { AccountMemberResourceSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import { withCompanyScope } from '#services/models/scoped_model'

/** The link between a company member and the scheduled person they are. */
export default class AccountMemberResource extends compose(
  AccountMemberResourceSchema,
  withCompanyScope
) {
  @column(isoTimestampColumn('account_member_resources', 'created_at'))
  declare createdAt: ISOTimestamp

  @column(isoTimestampColumn('account_member_resources', 'updated_at'))
  declare updatedAt: ISOTimestamp
}
