import factory from '@adonisjs/lucid/factories'
import CompanyPlanningRevision from '#models/company_planning_revision'

/** A company's first planning revision: merge `companyId` and any other `revision`. */
export const CompanyPlanningRevisionFactory = factory
  .define(CompanyPlanningRevision, () => ({ revision: 1 }))
  .build()
