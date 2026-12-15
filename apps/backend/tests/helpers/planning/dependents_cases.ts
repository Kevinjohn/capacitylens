import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import type { Activity, AppData, ID } from '@capacitylens/shared/types/entities'
import type { DomainErrorCode } from '@capacitylens/shared/domain/errors'
import {
  A1,
  makeActivity,
  makeAllocation,
  makeClient,
  makeCompany,
  makeProject,
  type Failure,
} from '#tests/helpers/planning/assertion_test_kit'

export function makeDependentData(overrides: Partial<AppData> = {}): AppData {
  return {
    ...createEmptyAppData(),
    companies: [makeCompany(A1, 'Wayne')],
    clients: [makeClient('c1')],
    projects: [makeProject('p1'), makeProject('p2'), makeProject('p3')],
    activities: [makeActivity('t1')],
    ...overrides,
  }
}

export const pass = undefined
export const refusal = (code: DomainErrorCode, message: string): Failure => ({ code, message })
export const placeholderDependents = refusal(
  'E_PLACEHOLDER_PROJECT_DEPENDENTS',
  'Reassign or remove this placeholder’s work before changing its bound project.'
)
export const activityDependents = refusal(
  'E_ACTIVITY_PROJECT_DEPENDENTS',
  'Reassign placeholder work before changing this activity’s project.'
)
export const work = (resourceId: ID, activityId: ID, hoursPerDay = 8) =>
  makeAllocation(`a-${resourceId}-${activityId}`, { resourceId, activityId, hoursPerDay })
export const allProjectsActivity = (id: ID): Activity =>
  makeActivity(id, { kind: 'allProjects', projectId: null })

export type EditRow<T> = [
  title: string,
  expected: Failure | undefined,
  data: AppData,
  edit: { id: ID; merged: T; existing?: T },
]
