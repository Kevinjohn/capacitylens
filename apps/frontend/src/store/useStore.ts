import { create } from 'zustand'
import { createCompanySlice } from './slices/companySlice'
import { createPlanningSessionSlice } from './slices/planningSessionSlice'
import { createRuntimeSlice } from './slices/runtimeSlice'
import { createSchedulerSlice } from './slices/schedulerSlice'
import { createPlanningTransport } from '@/data/planning/planningTransport'
import { createPlanningActions, isPlanningWriteBlocked } from './planningActions'
import { buildEmptyFilters } from './types'
import type { StoreState } from './types'

export type {
  CompanySummary,
  Draft,
  DrawMode,
  FilterPatch,
  Filters,
  MasqueradeRuntimeState,
  Notice,
  Patch,
  SchedulerUI,
  StoreState,
  WeeksZoom,
} from './types'
export {
  clearEntityLenses,
  buildEmptyFilters,
  hasActiveFilters,
  hasLensFilter,
  hasProjectClientLens,
} from './types'

/**
 * The app store: active company projection, ephemeral UI/viewport state, and server-backed
 * planning actions.
 */
export const useStore = create<StoreState>()((set, get, store) => ({
  ...createCompanySlice()(set, get, store),
  ...createRuntimeSlice(set, get, store),
  ...createSchedulerSlice(buildEmptyFilters)(set, get, store),
  ...createPlanningSessionSlice(() => isPlanningWriteBlocked(get()), createPlanningTransport())(
    set,
    get,
    store
  ),
  ...createPlanningActions(get),
}))
