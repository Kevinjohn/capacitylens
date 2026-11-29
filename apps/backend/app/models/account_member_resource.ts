import { AccountMemberResourceSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import type { DateTime } from 'luxon'
import { timestampColumn } from '#services/models/scalar_column'
import { withCompanyScope } from '#services/models/scoped_model'

/** The link between a company member and the scheduled person they are. */
export default class AccountMemberResource extends compose(
  AccountMemberResourceSchema,
  withCompanyScope
) {
  @column.dateTime(timestampColumn('account_member_resources', 'created_at'))
  declare createdAt: DateTime

  @column.dateTime(timestampColumn('account_member_resources', 'updated_at'))
  declare updatedAt: DateTime
}
