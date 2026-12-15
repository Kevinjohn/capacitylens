import { createStore } from 'zustand/vanilla'
import { vi } from 'vitest'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import type { Company, AppData, ISODate } from '@capacitylens/shared/types/entities'
import type { PlanningMutationSuccess } from '@/api/planningContracts'
import { createPlanningCache, createPlanningCacheState } from '@/data/planning/planningCache'
import type {
  PlanningCacheState,
  PlanningSnapshot,
  PlanningTransport,
} from '@/data/planning/planningCacheTypes'
import { getMasqueradeToken } from '@/api/masqueradeToken'
import { makeCompany } from '@/test/fixtures'
import { makeReceipt } from '@/test/planning/makeReceipt'
import { makePlanningAccess } from '@/test/planning/planningAccessFixtures'

export { makeReceipt }

export const context = { identity: 'actor-1', companyId: 'company-1' }
export const intent = {
  operation: 'allocation.update',
  id: 'allocation-1',
  changes: { startDate: '2026-10-21' },
} as const
const makeState = (): PlanningCacheState => createPlanningCacheState()
/** The company date every canonical read in these tests carries. */
export const companyToday: ISODate = '2026-06-03'
export const makeCanonicalData = (companyOverrides: Partial<Company> = {}): AppData => ({
  ...createEmptyAppData(),
  companies: [makeCompany({ id: context.companyId, ...companyOverrides })],
})

/**
 * A cache over `transport`. Reads come from queued snapshots, then the transport, then the
 * latest known server state.
 */
export function createHarness(transport: PlanningTransport) {
  const store = createStore<PlanningCacheState>(() => makeState())
  const snapshots: PlanningSnapshot[] = []
  let serverSnapshot: PlanningSnapshot = {
    revision: 0,
    access: makePlanningAccess(),
    data: makeCanonicalData(),
    today: companyToday,
  }
  const read = vi.fn<PlanningTransport['read']>(async (clientContext, signal, request) => {
    const snapshot = snapshots.shift()
    if (snapshot) {
      serverSnapshot = snapshot
      return snapshot
    }
    const result: unknown = await transport.read(clientContext, signal, request)
    if (typeof result === 'object' && result !== null) {
      return result as PlanningSnapshot
    }
    return serverSnapshot
  })
  let id = 0
  const cache = createPlanningCache({
    readMasqueradeToken: getMasqueradeToken,
    getState: store.getState,
    setState: store.setState,
    transport: {
      ...transport,
      read,
      async execute(...args) {
        const receipt = await transport.execute(...args)
        // A malformed reply may carry no receipt; pass it through for the cache to judge.
        const revision = (receipt as PlanningMutationSuccess | null)?.revision
        if (revision !== undefined) {
          serverSnapshot = { ...serverSnapshot, revision }
        }
        return receipt
      },
    },
    createMutationId: vi.fn(() => `mutation-${++id}`),
  })
  return {
    cache,
    read,
    state: store.getState,
    async readSnapshot(snapshot: PlanningSnapshot) {
      snapshots.push(snapshot)
      return cache.refresh()
    },
  }
}
