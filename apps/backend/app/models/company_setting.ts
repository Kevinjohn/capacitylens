import type { ISOTimestamp } from '@capacitylens/shared/types/entities'
import { isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { CompanySettingSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import { withCompanyScope } from '#services/models/scoped_model'

/** One company setting; `value` holds its JSON-encoded value. */
export default class CompanySetting extends compose(CompanySettingSchema, withCompanyScope) {
  @column(isoTimestampColumn('company_settings', 'created_at')) declare createdAt: ISOTimestamp
  @column(isoTimestampColumn('company_settings', 'updated_at')) declare updatedAt: ISOTimestamp
}
