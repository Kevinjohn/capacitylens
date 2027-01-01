import { ResourceSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import type { ISODate, Weekday, ISOTimestamp } from '@capacitylens/shared/types/entities'
import { withCompanyScope } from '#services/models/scoped_model'
import { isWeekday } from '#services/models/scalar_column'
import {
  booleanColumn,
  isArrayOf,
  isoDateColumn,
  isoTimestampColumn,
  jsonColumn,
} from '@kevinjohn/adonisjs-lucid-checked-columns'

/** A company-scoped resource; working-day and half-day arrays contain validated weekdays. */
export default class Resource extends compose(ResourceSchema, withCompanyScope) {
  @column(jsonColumn('resources', 'working_days', isArrayOf(isWeekday)))
  declare workingDays: Weekday[]

  @column(jsonColumn('resources', 'half_days', isArrayOf(isWeekday)))
  declare halfDays: Weekday[]

  @column(booleanColumn('resources', 'is_favourite'))
  declare isFavourite: boolean | null

  @column(isoTimestampColumn('resources', 'archived_at')) declare archivedAt: ISOTimestamp | null
  @column(isoTimestampColumn('resources', 'created_at')) declare createdAt: ISOTimestamp
  @column(isoDateColumn('resources', 'first_available_date'))
  declare firstAvailableDate: ISODate | null
  @column(isoDateColumn('resources', 'last_available_date'))
  declare lastAvailableDate: ISODate | null
  @column(isoTimestampColumn('resources', 'updated_at')) declare updatedAt: ISOTimestamp
}
