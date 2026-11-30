import type { ISOTimestamp } from '@capacitylens/shared/types/entities'
import { isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { PlanningMutationSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import { withCompanyScope } from '#services/models/scoped_model'

/** The commitment marker of one committed planning mutation. */
export default class PlanningMutation extends compose(PlanningMutationSchema, withCompanyScope) {
  @column(isoTimestampColumn('planning_mutations', 'created_at')) declare createdAt: ISOTimestamp
}
