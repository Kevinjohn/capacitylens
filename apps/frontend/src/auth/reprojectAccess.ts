import { useStore } from '@/store/useStore'
import { refreshCompanySummaries } from './useCompanySummaries'

/** Options controlling which actor-dependent read models {@link reprojectAccess} reloads. */
export interface ReprojectAccessOptions {
  /** Whether to re-read `/api/v1/companies`. Defaults to true. */
  includeCompanySummaries?: boolean
  /** Whether to bypass any in-flight planning read for `companyId`. Defaults to true. */
  fresh?: boolean
}

/** Reload every actor-dependent read model while server writes remain suspended. */
export async function reprojectAccess(
  companyId: string,
  options?: ReprojectAccessOptions
): Promise<boolean> {
  const includeCompanySummaries = options?.includeCompanySummaries ?? true
  const fresh = options?.fresh ?? true
  const store = useStore.getState()
  const priorBootstrap = !includeCompanySummaries ? store.companySummariesBootstrap : null
  const priorRevision = store.membershipRevision
  store.invalidateMemberships()
  if (
    priorBootstrap &&
    priorBootstrap.membershipRevision === priorRevision &&
    priorBootstrap.requestId === useStore.getState().companySummariesRequestId
  ) {
    // Carry forward a directory just seeded by /bootstrap so PermissionProvider reuses it
    // after this membership invalidation without firing a duplicate /companies read.
    useStore.setState({
      companySummariesBootstrap: {
        ...priorBootstrap,
        membershipRevision: useStore.getState().membershipRevision,
      },
    })
  }
  if (includeCompanySummaries) {
    const summaries = await refreshCompanySummaries({
      preserveActiveCompanyIfMissing: true,
    })
    if (summaries === null) return false
  }
  return (
    useStore.getState().activeCompanyId === companyId &&
    useStore.getState().refreshPlanning(fresh ? { fresh: true } : undefined)
  )
}
