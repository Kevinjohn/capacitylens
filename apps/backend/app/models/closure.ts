import { ClosureSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import type { ISODate, ISOTimestamp } from '@capacitylens/shared/types/entities'
import { withCompanyScope } from '#services/models/scoped_model'
import { isoDateColumn, isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'

/** A company-scoped closure. */
export default class Closure extends compose(ClosureSchema, withCompanyScope) {
  @column(isoTimestampColumn('closures', 'created_at')) declare createdAt: ISOTimestamp
  @column(isoDateColumn('closures', 'end_date')) declare endDate: ISODate
  @column(isoDateColumn('closures', 'start_date')) declare startDate: ISODate
  @column(isoTimestampColumn('closures', 'updated_at')) declare updatedAt: ISOTimestamp
}
