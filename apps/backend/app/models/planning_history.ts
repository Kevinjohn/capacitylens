import { PlanningHistorySchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { withCompanyScope } from '#services/models/scoped_model'

/** A company's one undo and redo history; `entriesJson` holds its JSON-encoded entries. */
export default class PlanningHistory extends compose(PlanningHistorySchema, withCompanyScope) {}
