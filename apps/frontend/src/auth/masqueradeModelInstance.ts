import { setMasqueradeEndedHandler } from '@/api/fetchApi'
import { createPlanningTransport } from '@/data/planning/planningTransport'
import { useStore } from '@/store/useStore'
import { masqueradeApi } from './masqueradeApi'
import { getMasqueradeToken, setMasqueradeToken } from '@/api/masqueradeToken'
import { MasqueradeModel } from './masqueradeModel'

/** Coordinates company switching and masquerade reload transitions. */
export const masqueradeModel = new MasqueradeModel({
  switchCompany: async (companyId) => {
    useStore.getState().setActiveCompany(companyId)
    return companyId === null || (await useStore.getState().refreshPlanning())
      ? { kind: 'reloaded' }
      : { kind: 'failed' }
  },
  readBootstrapCompany: async (companyId) => {
    const snapshot = await createPlanningTransport().read(
      {
        identity: Symbol('masquerade bootstrap'),
        companyId,
        masqueradeToken: getMasqueradeToken(),
      },
      new AbortController().signal
    )
    // A read that names no revision always carries the rows.
    if (snapshot.content === 'unchanged') return null
    return snapshot.data.companies.find((company) => company.id === companyId)?.name ?? null
  },
  api: masqueradeApi,
  readState: () => useStore.getState(),
  setMasqueradeToken,
  reloadTo: (path) => window.location.assign(path),
})

// A server-ended or mismatched masquerade context reloads the app cleanly.
setMasqueradeEndedHandler(() => masqueradeModel.restoreServerEndedProjection())

/** Whether a masquerade boundary transition is intentionally reloading the page. */
export function isMasqueradeReloading(): boolean {
  return masqueradeModel.isReloading()
}
