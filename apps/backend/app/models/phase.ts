import type { ISOTimestamp } from '@capacitylens/shared/types/entities'
import { isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { PhaseSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import { withCompanyScope } from '#services/models/scoped_model'

/** A company-scoped project phase. */
export default class Phase extends compose(PhaseSchema, withCompanyScope) {
  @column(isoTimestampColumn('phases', 'created_at')) declare createdAt: ISOTimestamp
  @column(isoTimestampColumn('phases', 'updated_at')) declare updatedAt: ISOTimestamp
}
