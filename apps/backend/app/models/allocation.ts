import { AllocationSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import type { ISODate, ISOTimestamp } from '@capacitylens/shared/types/entities'
import { withCompanyScope } from '#services/models/scoped_model'
import {
  booleanColumn,
  isoDateColumn,
  isoTimestampColumn,
} from '@kevinjohn/adonisjs-lucid-checked-columns'

/** A company-scoped allocation. */
export default class Allocation extends compose(AllocationSchema, withCompanyScope) {
  @column(booleanColumn('allocations', 'ignore_working_days'))
  declare ignoreWorkingDays: boolean | null

  @column(isoTimestampColumn('allocations', 'created_at')) declare createdAt: ISOTimestamp
  @column(isoDateColumn('allocations', 'end_date')) declare endDate: ISODate
  @column(isoDateColumn('allocations', 'start_date')) declare startDate: ISODate
  @column(isoTimestampColumn('allocations', 'updated_at')) declare updatedAt: ISOTimestamp
}
