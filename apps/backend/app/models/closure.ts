import { ClosureSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { withSoftDeletes } from '@kevinjohn/adonisjs-lucid-soft-delete'
import { timestampColumn } from '#services/models/scalar_column'
import type { DateTime } from 'luxon'
import { column } from '@adonisjs/lucid/orm'
import type { ISODate } from '@capacitylens/shared/types/entities'
import { withCompanyScope } from '#services/models/scoped_model'
import { isoDateColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
/** A company-scoped closure; deletion metadata stays internal to restoration. */
export default class Closure extends compose(ClosureSchema, withSoftDeletes, withCompanyScope) {
  @column.dateTime(timestampColumn('closures', 'created_at')) declare createdAt: DateTime
  @column.dateTime({ serializeAs: null }) declare deletedAt: DateTime | null
  @column({ serializeAs: null }) declare deletedBatchId: string | null
  @column(isoDateColumn('closures', 'end_date')) declare endDate: ISODate
  @column(isoDateColumn('closures', 'start_date')) declare startDate: ISODate
  @column.dateTime(timestampColumn('closures', 'updated_at')) declare updatedAt: DateTime
}
