import type { ISOTimestamp } from '@capacitylens/shared/types/entities'
import { isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { DeletedBatchSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import { withCompanyScope } from '#services/models/scoped_model'

/** A restoration group: one deletion its actor's sign-in can restore once. */
export default class DeletedBatch extends compose(DeletedBatchSchema, withCompanyScope) {
  @column(isoTimestampColumn('deleted_batches', 'consumed_at'))
  declare consumedAt: ISOTimestamp | null

  @column(isoTimestampColumn('deleted_batches', 'created_at')) declare createdAt: ISOTimestamp
}
