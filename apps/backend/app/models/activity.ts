import type { ISOTimestamp } from '@capacitylens/shared/types/entities'
import { isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { ActivitySchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import { withCompanyScope } from '#services/models/scoped_model'
/** A company-scoped activity; its kind governs project and phase references. */
export default class Activity extends compose(ActivitySchema, withCompanyScope) {
  @column(isoTimestampColumn('activities', 'archived_at'))
  declare archivedAt: ISOTimestamp | null
  @column(isoTimestampColumn('activities', 'created_at')) declare createdAt: ISOTimestamp
  @column(isoTimestampColumn('activities', 'updated_at')) declare updatedAt: ISOTimestamp
}
