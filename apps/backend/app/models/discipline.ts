import type { ISOTimestamp } from '@capacitylens/shared/types/entities'
import { isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { DisciplineSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import { withCompanyScope } from '#services/models/scoped_model'

/** A company-scoped discipline. */
export default class Discipline extends compose(DisciplineSchema, withCompanyScope) {
  @column(isoTimestampColumn('disciplines', 'created_at')) declare createdAt: ISOTimestamp
  @column(isoTimestampColumn('disciplines', 'updated_at')) declare updatedAt: ISOTimestamp
}
