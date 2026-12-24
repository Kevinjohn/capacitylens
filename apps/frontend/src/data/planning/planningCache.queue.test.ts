import { describe, expect, it, vi } from 'vitest'
import type { PlanningIntent, PlanningMutationSuccess } from '@/api/planningContracts'
import type { PlanningTransport } from './planningCacheTypes'
import { PlanningCacheError } from './planningErrors'
import { applyPendingVisualOverlay } from '@/components/scheduler/pendingVisualOverlay'
import {
  companyToday,
  context,
  createHarness,
  makeCanonicalData,
  makeReceipt,
} from '@/test/planning/planningCacheTestKit'
import { makePlanningAccess } from '@/test/planning/planningAccessFixtures'
import { makeAllocation } from '@/test/fixtures'
import { createDeferred } from '@/test/createDeferred'

describe('planning cache sequential write queue', () => {
  it('drains queued writes sequentially, advances baseRevision, and overlays all pending bars', async () => {
    const firstAllocation = makeAllocation({
      id: 'alloc-1',
      companyId: context.companyId,
      resourceId: 'res-1',
      startDate: '2026-06-01',
      endDate: '2026-06-05',
      hoursPerDay: 8,
    })
    const secondAllocation = makeAllocation({
      id: 'alloc-2',
      companyId: context.companyId,
      resourceId: 'res-1',
      startDate: '2026-06-08',
      endDate: '2026-06-12',
      hoursPerDay: 8,
    })
    const canonical = {
      ...makeCanonicalData(),
      allocations: [firstAllocation, secondAllocation],
    }

    const firstReply = createDeferred<PlanningMutationSuccess>()
    const secondReply = createDeferred<PlanningMutationSuccess>()
    const replies = [firstReply.promise, secondReply.promise]
    const execute = vi.fn<PlanningTransport['execute']>(() => {
      const next = replies.shift()
      if (!next) throw new Error('Unexpected extra execute call')
      return next
    })

    const h = createHarness({ execute, read: vi.fn<PlanningTransport['read']>() })
    h.cache.setContext(context)
    await h.readSnapshot({
      revision: 4,
      access: makePlanningAccess(),
      data: canonical,
      today: companyToday,
    })

    const firstIntent: PlanningIntent = {
      operation: 'allocation.update',
      id: 'alloc-1',
      changes: { startDate: '2026-06-02', endDate: '2026-06-06' },
    }
    const secondIntent: PlanningIntent = {
      operation: 'allocation.update',
      id: 'alloc-2',
      changes: { startDate: '2026-06-10', endDate: '2026-06-14' },
    }

    const firstPromise = h.cache.execute(h.cache.begin(), firstIntent)
    const secondPromise = h.cache.execute(h.cache.begin(), secondIntent)

    // Only the first request has been dispatched; the second sits in the queue.
    expect(execute).toHaveBeenCalledTimes(1)
    expect(execute.mock.calls[0]?.[1]).toMatchObject({ baseRevision: 4, intent: firstIntent })

    const phaseWhileQueued = h.state().planning.phase
    expect(phaseWhileQueued.kind).toBe('writing')
    if (phaseWhileQueued.kind === 'writing') {
      expect(phaseWhileQueued.queued).toHaveLength(1)
    }

    // Both drags appear at their dropped positions simultaneously in the visual overlay.
    const overlaid = applyPendingVisualOverlay(
      h.state().data.allocations,
      h.state().planning.phase,
      context.companyId
    )
    expect(overlaid.find((row) => row.id === 'alloc-1')).toMatchObject({
      startDate: '2026-06-02',
      endDate: '2026-06-06',
    })
    expect(overlaid.find((row) => row.id === 'alloc-2')).toMatchObject({
      startDate: '2026-06-10',
      endDate: '2026-06-14',
    })

    // First write commits with contiguous revision 5; second dispatches immediately with baseRevision 5.
    const firstMutationId = execute.mock.calls[0]?.[1].mutationId
    if (!firstMutationId) throw new Error('Expected first mutationId')
    const updatedFirst = { ...firstAllocation, startDate: '2026-06-02', endDate: '2026-06-06' }
    firstReply.resolve({
      ...makeReceipt(firstMutationId, 5),
      changes: {
        upserts: [{ entity: 'allocations', row: updatedFirst }],
        removed: [],
      },
    })
    await firstPromise

    expect(execute).toHaveBeenCalledTimes(2)
    expect(execute.mock.calls[1]?.[1]).toMatchObject({ baseRevision: 5, intent: secondIntent })
    // Zero snap-back during handoff: phase stays 'writing' with the second drag active.
    expect(h.state().planning.phase.kind).toBe('writing')

    const secondMutationId = execute.mock.calls[1]?.[1].mutationId
    if (!secondMutationId) throw new Error('Expected second mutationId')
    const updatedSecond = { ...secondAllocation, startDate: '2026-06-10', endDate: '2026-06-14' }
    secondReply.resolve({
      ...makeReceipt(secondMutationId, 6),
      changes: {
        upserts: [{ entity: 'allocations', row: updatedSecond }],
        removed: [],
      },
    })
    await secondPromise

    expect(h.state().planning.revision).toBe(6)
    expect(h.state().planning.phase.kind).toBe('ready')
    expect(h.state().data.allocations.find((row) => row.id === 'alloc-1')?.startDate).toBe(
      '2026-06-02'
    )
    expect(h.state().data.allocations.find((row) => row.id === 'alloc-2')?.startDate).toBe(
      '2026-06-10'
    )
  })

  it('continues draining queued writes after a 422 refusal on the active write', async () => {
    const firstAllocation = makeAllocation({
      id: 'alloc-1',
      companyId: context.companyId,
      startDate: '2026-06-01',
    })
    const secondAllocation = makeAllocation({
      id: 'alloc-2',
      companyId: context.companyId,
      startDate: '2026-06-08',
    })
    const firstReply = createDeferred<PlanningMutationSuccess>()
    const secondReply = createDeferred<PlanningMutationSuccess>()
    const execute = vi
      .fn<PlanningTransport['execute']>()
      .mockReturnValueOnce(firstReply.promise)
      .mockReturnValueOnce(secondReply.promise)

    const h = createHarness({ execute, read: vi.fn<PlanningTransport['read']>() })
    h.cache.setContext(context)
    await h.readSnapshot({
      revision: 2,
      access: makePlanningAccess(),
      data: { ...makeCanonicalData(), allocations: [firstAllocation, secondAllocation] },
      today: companyToday,
    })

    const firstPromise = h.cache.execute(h.cache.begin(), {
      operation: 'allocation.update',
      id: 'alloc-1',
      changes: { startDate: '2026-06-02' },
    })
    const secondPromise = h.cache.execute(h.cache.begin(), {
      operation: 'allocation.update',
      id: 'alloc-2',
      changes: { startDate: '2026-06-10' },
    })

    firstReply.reject({ status: 422, code: 'E_VALIDATION_ERROR', message: 'Invalid dates' })
    await expect(firstPromise).rejects.toMatchObject({ status: 422 })

    expect(execute).toHaveBeenCalledTimes(2)
    expect(execute.mock.calls[1]?.[1].baseRevision).toBe(2)

    const secondMutationId = execute.mock.calls[1]?.[1].mutationId
    if (!secondMutationId) throw new Error('Expected second mutationId')
    secondReply.resolve({
      ...makeReceipt(secondMutationId, 3),
      changes: {
        upserts: [{ entity: 'allocations', row: { ...secondAllocation, startDate: '2026-06-10' } }],
        removed: [],
      },
    })
    await expect(secondPromise).resolves.toMatchObject({ revision: 3 })
    expect(h.state().planning.revision).toBe(3)
    expect(h.state().data.allocations.find((row) => row.id === 'alloc-1')?.startDate).toBe(
      '2026-06-01'
    )
    expect(h.state().data.allocations.find((row) => row.id === 'alloc-2')?.startDate).toBe(
      '2026-06-10'
    )
  })

  it('rejects queued writes cleanly when context changes or a non-contiguous read fails', async () => {
    const firstReply = createDeferred<PlanningMutationSuccess>()
    const read = vi
      .fn<PlanningTransport['read']>()
      .mockResolvedValueOnce({
        revision: 1,
        access: makePlanningAccess(),
        data: makeCanonicalData(),
        today: companyToday,
      })
      .mockRejectedValueOnce(new TypeError('network down'))
    const execute = vi.fn<PlanningTransport['execute']>().mockReturnValueOnce(firstReply.promise)

    const h = createHarness({ execute, read })
    h.cache.setContext(context)
    await h.cache.refresh()

    const firstPromise = h.cache.execute(h.cache.begin(), {
      operation: 'allocation.delete',
      id: 'alloc-1',
    })
    const secondPromise = h.cache.execute(h.cache.begin(), {
      operation: 'allocation.delete',
      id: 'alloc-2',
    })

    // Non-contiguous receipt triggers read(), which fails and leaves readError !== null.
    const firstMutationId = execute.mock.calls[0]?.[1].mutationId
    if (!firstMutationId) throw new Error('Expected first mutationId')
    firstReply.resolve(makeReceipt(firstMutationId, 4))
    await expect(firstPromise).resolves.toMatchObject({ revision: 4 })
    await expect(secondPromise).rejects.toThrow('Planning is not ready for a new change.')
    expect(execute).toHaveBeenCalledTimes(1)

    // Verify context change also rejects queued writes.
    const thirdReply = createDeferred<PlanningMutationSuccess>()
    const h2 = createHarness({
      execute: vi.fn<PlanningTransport['execute']>().mockReturnValueOnce(thirdReply.promise),
      read: vi.fn<PlanningTransport['read']>(),
    })
    h2.cache.setContext(context)
    await h2.readSnapshot({
      revision: 1,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })
    const active = h2.cache.execute(h2.cache.begin(), {
      operation: 'allocation.delete',
      id: 'alloc-1',
    })
    const queued = h2.cache.execute(h2.cache.begin(), {
      operation: 'allocation.delete',
      id: 'alloc-2',
    })
    h2.cache.setContext(null)
    await expect(queued).rejects.toThrow(
      'Planning context changed before the change could be sent.'
    )
    thirdReply.reject(new DOMException('Aborted', 'AbortError'))
    await expect(active).rejects.toThrow()
  })
})

describe('planning cache settings saves by one person', () => {
  const [T0, T1, T2, T3] = ['09:00', '09:01', '09:02', '09:03'].map(
    (time) => `2026-06-01T${time}:00.000Z`
  ) as [string, string, string, string]
  const settingsIntent: PlanningIntent = {
    operation: 'settings.update',
    changes: { dateStyle: 'month-day' },
  }

  /** A cache over a server that refuses a stale company timestamp and stamps each save in turn. */
  async function openCompany() {
    const stamps = [T0, T1, T2, T3]
    let saves = 0
    const data = () => makeCanonicalData({ updatedAt: stamps[saves] ?? T3 })
    const execute = vi.fn<PlanningTransport['execute']>(async (_context, execution) => {
      if (execution.expectedUpdatedAt !== stamps[saves]) {
        throw new PlanningCacheError('The company changed.', 'E_STALE_REVISION', 409)
      }
      saves += 1
      return makeReceipt(execution.mutationId, saves, {
        changes: {
          upserts: data().companies.map((row) => ({ entity: 'companies', row })),
          removed: [],
        },
      })
    })
    const read = vi.fn<PlanningTransport['read']>(async () => ({
      revision: saves,
      access: makePlanningAccess(),
      data: data(),
      today: companyToday,
    }))
    const h = createHarness({ execute, read })
    h.cache.setContext(context)
    await h.cache.refresh()
    return {
      save: (expectedUpdatedAt: string) =>
        h.cache.execute(h.cache.begin(), settingsIntent, expectedUpdatedAt),
      saveElsewhere: async () => {
        saves += 1
        await h.cache.refresh()
      },
      shownUpdatedAt: () => h.state().data.companies[0]?.updatedAt,
      sentUpdatedAt: () => execute.mock.lastCall?.[1].expectedUpdatedAt,
    }
  }

  it('sends an edit begun before two of their saves with the timestamp of the latest', async () => {
    const company = await openCompany()
    await company.save(T0)
    await company.save(T1)

    await expect(company.save(T0)).resolves.toMatchObject({ status: 'committed' })
    expect(company.sentUpdatedAt()).toBe(T2)
  })

  it('stops at their own latest save, so a later save by someone else refuses the edit', async () => {
    const company = await openCompany()
    await company.save(T0)
    await company.saveElsewhere()
    expect(company.shownUpdatedAt()).toBe(T2)

    await expect(company.save(T0)).rejects.toMatchObject({ code: 'E_STALE_REVISION' })
    expect(company.sentUpdatedAt()).toBe(T1)
  })
})
