import type { Project, Resource } from '@capacitylens/shared/types/entities'
import type { ProjectedPlanningRow } from '#validators/planning/contracts'

declare const resource: Resource

export const paired: ProjectedPlanningRow = { entity: 'resources', row: resource }

// @ts-expect-error A resource is not a row of the projects collection.
export const mismatched: ProjectedPlanningRow = { entity: 'projects', row: resource }

// Checking the entity key narrows the row to that collection's type.
export const readProject = (change: ProjectedPlanningRow): Project | null =>
  change.entity === 'projects' ? change.row : null
