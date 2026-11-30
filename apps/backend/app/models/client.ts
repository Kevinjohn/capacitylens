import type { ISOTimestamp } from '@capacitylens/shared/types/entities'
import { isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { ClientSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import { booleanColumn } from '#services/models/scalar_column'
import { withCompanyScope } from '#services/models/scoped_model'
/** A client row. `isPrivate` hides the name from non-owners; `builtin` marks the internal client. */
export default class Client extends compose(ClientSchema, withCompanyScope) {
  @column(booleanColumn('clients', 'is_private'))
  declare isPrivate: boolean | null

  @column(booleanColumn('clients', 'builtin'))
  declare builtin: boolean | null

  @column(isoTimestampColumn('clients', 'archived_at')) declare archivedAt: ISOTimestamp | null
  @column(isoTimestampColumn('clients', 'created_at')) declare createdAt: ISOTimestamp
  @column(isoTimestampColumn('clients', 'updated_at')) declare updatedAt: ISOTimestamp
}
