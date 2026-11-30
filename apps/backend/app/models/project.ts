import type { ISOTimestamp } from '@capacitylens/shared/types/entities'
import { isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { ProjectSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import { booleanColumn } from '#services/models/scalar_column'
import { withCompanyScope } from '#services/models/scoped_model'
/** A company-scoped project; `isPrivate` protects its name in member projections. */
export default class Project extends compose(ProjectSchema, withCompanyScope) {
  @column(booleanColumn('projects', 'is_private'))
  declare isPrivate: boolean | null

  @column(isoTimestampColumn('projects', 'archived_at')) declare archivedAt: ISOTimestamp | null
  @column(isoTimestampColumn('projects', 'created_at')) declare createdAt: ISOTimestamp
  @column(isoTimestampColumn('projects', 'updated_at')) declare updatedAt: ISOTimestamp
}
