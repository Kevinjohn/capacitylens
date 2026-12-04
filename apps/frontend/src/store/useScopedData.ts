import { useStore } from './useStore'
import {
  buildActiveData,
  LIFECYCLE_ENTITY_KEYS,
  resolveLifecycleStatus,
} from '@capacitylens/shared/domain/lifecycle'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import type { AppData } from '@capacitylens/shared/types/entities'

const emptyScopedData = createEmptyAppData()
const activeCache = new WeakMap<AppData, AppData>()

// Every hidden row in `buildActiveData` either carries an archived tombstone itself or has a
// resolved ancestor in `LIFECYCLE_ENTITY_KEYS` that does; unresolved references stay visible.
function isAlreadyActive(data: AppData): boolean {
  for (const key of LIFECYCLE_ENTITY_KEYS) {
    for (const row of data[key]) {
      if (resolveLifecycleStatus(row) !== 'active') return false
    }
  }
  return true
}

/** The published dataset when it is `companyId`'s, otherwise one stable empty dataset. The planning
 * read is rejected unless every row is the context company's, so only a whole dataset can belong
 * to another company: the previous one, while a company switch has not reached the planning context.
 */
export function resolveSharedScopedData(data: AppData, companyId: string | null): AppData {
  const [company, ...others] = data.companies
  return companyId !== null && company?.id === companyId && others.length === 0
    ? data
    : emptyScopedData
}

/** Memoizes the active-only projection of a company-scoped set. */
export function resolveSharedActiveData(data: AppData): AppData {
  let active = activeCache.get(data)
  if (!active) {
    active = isAlreadyActive(data) ? data : buildActiveData(data)
    activeCache.set(data, active)
  }
  return active
}

/**
 * The read-side seam for company scoping. Components receive only the active company's entities.
 *
 * Returns the store's own `data` or one shared empty value, so the result is stable between renders,
 * avoiding the `useSyncExternalStore` fresh-object trap.
 *
 * @returns The active company's {@link AppData} set, or an empty `AppData` when no company is active.
 */
export function useScopedData(): AppData {
  return useStore((state) => resolveSharedScopedData(state.data, state.activeCompanyId))
}

/**
 * The active-only view projection: the same scoped AppData as {@link useScopedData}, but with
 * every archived resource/client/project/activity removed via the shared
 * `buildActiveData` helper, so the rule is single-sourced with the server's per-company read.
 *
 * Use this in the normal app views (scheduler, lists, forms' option-pickers, command palette, toolbar
 * filters); use the raw {@link useScopedData} only for consumers such as export that must retain
 * archived rows. Memoised
 * on the scoped base so the projected object is stable between renders (same `useSyncExternalStore`
 * stability contract as {@link useScopedData}).
 *
 * @returns The active company's {@link AppData} set with archived/soft-deleted rows excluded.
 */
export function useActiveScopedData(): AppData {
  const base = useScopedData()
  return resolveSharedActiveData(base)
}
