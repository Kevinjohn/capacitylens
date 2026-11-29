import { DeletedBatchSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import type { DateTime } from 'luxon'
import { timestampColumn } from '#services/models/scalar_column'
import { withCompanyScope } from '#services/models/scoped_model'

/** A restoration group: one deletion its actor's sign-in can restore once. */
export default class DeletedBatch extends compose(DeletedBatchSchema, withCompanyScope) {
  @column.dateTime(timestampColumn('deleted_batches', 'consumed_at'))
  declare consumedAt: DateTime | null

  @column.dateTime(timestampColumn('deleted_batches', 'created_at')) declare createdAt: DateTime
}
