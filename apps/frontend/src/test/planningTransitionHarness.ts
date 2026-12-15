import { getMasqueradeToken } from '@/api/masqueradeToken'
import { expect, vi } from 'vitest'
import { createStore } from 'zustand/vanilla'
import type { PlanningIntent } from '@/api/planningContracts'
import { makeCompany, makeAppData, makeClient } from '@/test/fixtures'
import { createPlanningCache, createPlanningCacheState } from '@/data/planning/planningCache'
import type {
  FullPlanningSnapshot,
  PlanningCacheState,
  PlanningCacheOptions,
  PlanningTransport,
} from '@/data/planning/planningCacheTypes'
import { makeReceipt } from '@/test/planning/makeReceipt'
import { makePlanningAccess } from '@/test/planning/planningAccessFixtures'

export { makeReceipt }

// Shared setup for the planning cache transition tests.

export const context = { identity: 'bruce-session', companyId: 'wayne' }
export const update: PlanningIntent = {
  operation: 'allocation.update',
  id: 'allocation-1',
  changes: { startDate: '2026-10-21' },
}

export function snapshot(revision: number, clientName = 'Wayne Enterprises'): FullPlanningSnapshot {
  return {
    revision,
    access: makePlanningAccess(),
    data: makeAppData({
      companies: [makeCompany({ id: 'wayne', name: 'Wayne Enterprises' })],
      clients: [makeClient({ id: 'client-1', companyId: 'wayne', name: clientName })],
    }),
    today: '2026-06-03',
  }
}

export type Options = Pick<PlanningCacheOptions, 'onAuthLoss'>

export function setup(options: Options = {}) {
  const store = createStore<PlanningCacheState>(() => createPlanningCacheState())
  const server = { revision: 1 }
  const read = vi.fn<PlanningTransport['read']>(async () => snapshot(server.revision))
  const execute = vi.fn<PlanningTransport['execute']>(async (_context, execution) => {
    server.revision = (execution.baseRevision ?? server.revision) + 1
    return makeReceipt(execution.mutationId, server.revision)
  })
  let id = 0
  const cache = createPlanningCache({
    readMasqueradeToken: getMasqueradeToken,
    getState: store.getState,
    setState: store.setState,
    transport: { read, execute },
    createMutationId: () => `mutation-${++id}`,
    ...options,
  })
  const state = () => store.getState()
  return { store, state, server, read, execute, cache }
}

export async function ready(options: Options = {}) {
  const h = setup(options)
  h.cache.setContext(context)
  await expect(h.cache.refresh()).resolves.toBe(true)
  return h
}
