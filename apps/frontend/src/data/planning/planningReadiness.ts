import { canWritePlanning } from './planningAccess'
import type { PlanningCacheMetadata } from './planningCacheTypes'

/** The one readiness rule: a writable, loaded context at a known revision with no read error
 * blocking further writes. Additional changes while writing queue sequentially behind the active write. */
export function isPlanningReadyForChange(planning: PlanningCacheMetadata): boolean {
  return (
    planning.context !== null &&
    canWritePlanning(planning.access) &&
    planning.revision !== null &&
    (planning.phase.kind === 'ready' ||
      (planning.phase.kind === 'writing' && planning.phase.readError === null))
  )
}
