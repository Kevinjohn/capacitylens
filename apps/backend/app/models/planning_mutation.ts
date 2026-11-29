import { PlanningMutationSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import type { DateTime } from 'luxon'
import { timestampColumn } from '#services/models/scalar_column'
import { withCompanyScope } from '#services/models/scoped_model'

/** The commitment marker of one committed planning mutation. */
export default class PlanningMutation extends compose(PlanningMutationSchema, withCompanyScope) {
  @column.dateTime(timestampColumn('planning_mutations', 'created_at')) declare createdAt: DateTime
}
