import { useEffect } from 'react'
import { subscribePlanningEvents } from '@/data/planning/planningEvents'
import { useStore } from './useStore'

/** Entering a company opens its planning context and loads its canonical planning snapshot. Moving
 * the grid's window reads nothing: its capacity figures are built from the rows already held.
 * Returns the unsubscribe. */
export function subscribePlanningRefresh(): () => void {
  return useStore.subscribe((state, previous) => {
    if (state.activeCompanyId !== previous.activeCompanyId) {
      void state.refreshPlanning()
    }
  })
}

/** Mounted once at the application root, before anything can change the active company. */
export function PlanningRefreshLifecycle() {
  useEffect(() => {
    const unsubscribeRefresh = subscribePlanningRefresh()
    const unsubscribeEvents = subscribePlanningEvents()
    return () => {
      unsubscribeEvents()
      unsubscribeRefresh()
    }
  }, [])
  return null
}
