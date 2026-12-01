import type { AppData, ID } from '@capacitylens/shared/types/entities'
import { resolveLifecycleStatus } from '@capacitylens/shared/domain/lifecycle'

type ActivityKindFilter = 'internal' | 'allProjects'
type ClientProjectSelection =
  { clientId: ID; projectId: ID | null } | { clientId: null; projectId: ID }
type NoClientProject = { clientId: null; projectId: null }
type NoActivity = { activityId: null; activityKind: null }
type FilterLens =
  | ({ lens: 'none' } & NoClientProject & NoActivity)
  | ({ lens: 'clientProject' } & ClientProjectSelection & NoActivity)
  | ({ lens: 'activity'; activityId: ID; activityKind: null } & NoClientProject)
  | ({ lens: 'activityKind'; activityId: null; activityKind: ActivityKindFilter } & NoClientProject)

type ViewFilters = {
  disciplineId: ID | null
  search: string
  hideTentative: boolean
  /** When a client/project/activity filter is active, also show resources with no work on it
   * (dimmed) so you can see who's free to staff. Off (the default) = filtering
   * hides them, leaving only the matching resources' rows. */
  showUnmatched: boolean
}

/** Schedule filters for discipline, work, search, and visibility preferences. */
export type Filters = ViewFilters & FilterLens

/** Values supplied by an individual filter control or a bulk filter action. */
export type FilterPatch = Partial<Omit<Filters, 'lens'>>

const NO_CLIENT_PROJECT: NoClientProject = { clientId: null, projectId: null }
const NO_ACTIVITY: NoActivity = { activityId: null, activityKind: null }
const NO_LENS = { lens: 'none', ...NO_CLIENT_PROJECT, ...NO_ACTIVITY } as const

/** Create the default schedule filters with no active lens. */
export const buildEmptyFilters = (): ViewFilters & Extract<FilterLens, { lens: 'none' }> => ({
  ...NO_LENS,
  disciplineId: null,
  search: '',
  hideTentative: false,
  showUnmatched: false,
})

/** Clear entity lenses while preserving search and display preferences. */
export const clearEntityLenses = (filters: Filters): Filters => ({
  ...filters,
  ...NO_LENS,
  disciplineId: null,
})

/** Check whether the project/client lens is active. */
export function hasProjectClientLens(filters: Filters): boolean {
  return filters.lens === 'clientProject'
}

/** Check whether any work lens is active for the show-unmatched view. */
export function hasLensFilter(filters: Filters): boolean {
  return filters.lens !== 'none'
}

function selectClientProject(
  filters: Filters,
  patch: FilterPatch,
  projects: AppData['projects']
): FilterLens {
  const { clientId = filters.clientId, projectId = filters.projectId } = patch
  // An explicit client change without a project also clears any project outside the new client.
  const retainProject =
    patch.clientId === undefined ||
    patch.projectId !== undefined ||
    (clientId !== null &&
      projects.some(
        (project) =>
          project.id === projectId &&
          project.clientId === clientId &&
          resolveLifecycleStatus(project) === 'active'
      ))
  const selectedProject = retainProject ? projectId : null
  if (clientId !== null) {
    return { lens: 'clientProject', ...NO_ACTIVITY, clientId, projectId: selectedProject }
  }
  if (selectedProject !== null) {
    return { lens: 'clientProject', ...NO_ACTIVITY, clientId, projectId: selectedProject }
  }
  return NO_LENS
}

function applyLensPatch(
  filters: Filters,
  patch: FilterPatch,
  projects: AppData['projects']
): FilterLens {
  // A bulk patch spanning multiple lenses gives kind precedence, followed by a specific activity.
  if (patch.activityKind != null) {
    return {
      lens: 'activityKind',
      ...NO_CLIENT_PROJECT,
      activityId: null,
      activityKind: patch.activityKind,
    }
  }
  if (patch.activityId != null) {
    return {
      lens: 'activity',
      ...NO_CLIENT_PROJECT,
      activityId: patch.activityId,
      activityKind: null,
    }
  }
  if (patch.clientId != null || patch.projectId != null || filters.lens === 'clientProject') {
    return selectClientProject(filters, patch, projects)
  }
  if (filters.lens === 'activity' && patch.activityId === null) return NO_LENS
  if (filters.lens === 'activityKind' && patch.activityKind === null) return NO_LENS
  return filters
}

/** Apply a filter patch while retaining exactly one work lens. */
export function applyFilterPatch(
  filters: Filters,
  patch: FilterPatch,
  projects: AppData['projects']
): Filters {
  const {
    disciplineId = filters.disciplineId,
    search = filters.search,
    hideTentative = filters.hideTentative,
    showUnmatched = filters.showUnmatched,
  } = patch
  return {
    ...applyLensPatch(filters, patch, projects),
    disciplineId,
    search,
    hideTentative,
    showUnmatched,
  }
}

/** Check whether any filter changes the visible schedule. */
export function hasActiveFilters(filters: Filters): boolean {
  return (
    hasLensFilter(filters) ||
    !!filters.disciplineId ||
    filters.search.trim() !== '' ||
    filters.hideTentative
  )
}
