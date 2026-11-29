import { CompanyPlanningRevisionSchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { withCompanyScope } from '#services/models/scoped_model'

/** A company's planning revision counter, keyed by the company. */
export default class CompanyPlanningRevision extends compose(
  CompanyPlanningRevisionSchema,
  withCompanyScope
) {}
