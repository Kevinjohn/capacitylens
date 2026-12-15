import { TimeOffSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import type { ISODate, ISOTimestamp } from '@capacitylens/shared/types/entities'
import { withCompanyScope } from '#services/models/scoped_model'
import { isoDateColumn, isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'

/** A company-scoped time-off row. */
export default class TimeOff extends compose(TimeOffSchema, withCompanyScope) {
  static table = 'time_off'
  @column(isoTimestampColumn('time_off', 'created_at')) declare createdAt: ISOTimestamp
  @column(isoDateColumn('time_off', 'end_date')) declare endDate: ISODate
  @column(isoDateColumn('time_off', 'start_date')) declare startDate: ISODate
  @column(isoTimestampColumn('time_off', 'updated_at')) declare updatedAt: ISOTimestamp
}
