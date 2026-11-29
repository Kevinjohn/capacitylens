import { CompanySettingSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import type { DateTime } from 'luxon'
import { timestampColumn } from '#services/models/scalar_column'
import { withCompanyScope } from '#services/models/scoped_model'

/** One company setting; `value` holds its JSON-encoded value. */
export default class CompanySetting extends compose(CompanySettingSchema, withCompanyScope) {
  @column.dateTime(timestampColumn('company_settings', 'created_at')) declare createdAt: DateTime
  @column.dateTime(timestampColumn('company_settings', 'updated_at')) declare updatedAt: DateTime
}
