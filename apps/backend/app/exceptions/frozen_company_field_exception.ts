import PlanningConflictException from '#exceptions/planning_conflict_exception'

/** Language, week start and time zone are fixed once the company exists. */
export default class FrozenCompanyFieldException extends PlanningConflictException {
  static message =
    'Language, week start and time zone are set when the company is created and cannot be changed.'
}
