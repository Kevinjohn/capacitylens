import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlanningIntent } from '@/api/planningContracts'
import type { PlanningTransport } from './planningCacheTypes'
import { readPlanningProblem } from './planningNotices'
import { setMasqueradeToken } from '@/api/masqueradeToken'
import {
  context,
  intent,
  makeCanonicalData,
  companyToday,
  makeReceipt,
  createHarness,
} from '@/test/planning/planningCacheTestKit'
import { makePlanningAccess } from '@/test/planning/planningAccessFixtures'
import { makeCompany, makeResource } from '@/test/fixtures'
import { createDeferred } from '@/test/createDeferred'
import type { PlanningMutationSuccess } from '@/api/planningContracts'
import type { PlanningSnapshot } from './planningCacheTypes'

afterEach(() => setMasqueradeToken(null))

describe('planning cache', () => {
  it('retains the draft revision through refresh and refuses the stale attempt without replay', async () => {
    const execute = vi
      .fn<PlanningTransport['execute']>()
      .mockRejectedValue({ status: 409, code: 'E_STALE_REVISION' })
    const read = vi.fn<PlanningTransport['read']>().mockResolvedValue({
      revision: 4,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })
    const h = createHarness({ execute, read })
    h.cache.setContext(context)
    await h.readSnapshot({
      revision: 3,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })
    const draft = h.cache.begin()
    await h.readSnapshot({
      revision: 4,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })
    expect(draft.baseRevision).toBe(3)
    await expect(h.cache.execute(draft, intent)).rejects.toMatchObject({
      code: 'E_STALE_REVISION',
    })
    expect(execute).toHaveBeenCalledTimes(1)
    expect(execute.mock.calls[0]?.[1].baseRevision).toBe(3)
    expect(read).toHaveBeenCalledTimes(1)
  })

  it('uses the final submitted intent with the revision captured when the gesture began', async () => {
    const execute = vi
      .fn<PlanningTransport['execute']>()
      .mockRejectedValue({ status: 409, code: 'E_STALE_REVISION' })
    const h = createHarness({
      execute,
      read: vi.fn<PlanningTransport['read']>().mockResolvedValue({
        revision: 2,
        access: makePlanningAccess(),
        data: makeCanonicalData(),
        today: companyToday,
      }),
    })
    h.cache.setContext(context)
    await h.readSnapshot({
      revision: 1,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })
    const gesture = h.cache.begin()
    await h.readSnapshot({
      revision: 2,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })
    const finalIntent = {
      operation: 'settings.update',
      changes: { timezone: 'Europe/Paris' },
    } as PlanningIntent
    await expect(h.cache.execute(gesture, finalIntent)).rejects.toMatchObject({
      code: 'E_STALE_REVISION',
    })
    expect(execute.mock.calls[0]?.[1]).toMatchObject({ baseRevision: 1, intent: finalIntent })
  })

  it('keeps acknowledged writes locked until every operation receives a canonical refresh', async () => {
    const read = vi
      .fn()
      .mockResolvedValueOnce({
        revision: 1,
        access: makePlanningAccess(),
        data: makeCanonicalData(),
        today: companyToday,
      })
      .mockRejectedValueOnce(new TypeError('read unavailable'))
    const execute = vi.fn<PlanningTransport['execute']>((_context, execution) =>
      Promise.resolve(makeReceipt(execution.mutationId, 2))
    )
    const h = createHarness({ execute, read })
    h.cache.setContext(context)
    await h.cache.refresh()
    const draft = h.cache.begin()
    await expect(h.cache.execute(draft, intent)).resolves.toMatchObject({
      revision: 2,
    })
    const { phase } = h.state().planning
    expect(phase).toMatchObject({ kind: 'writing', write: { commitment: { revision: 2 } } })
    expect(phase.kind === 'writing' && phase.readError).toBeInstanceOf(TypeError)
    expect(readPlanningProblem(h.state().planning)).toBe('unavailable')
    expect(() => h.cache.begin()).toThrow()
    await expect(h.cache.execute(draft, intent)).rejects.toThrow()
    expect(execute).toHaveBeenCalledTimes(1)
  })

  it('recomputes getting-started steps on committed receipt even when the follow-up read is unchanged', async () => {
    const read = vi
      .fn<PlanningTransport['read']>()
      .mockResolvedValueOnce({
        content: 'full',
        revision: 1,
        access: makePlanningAccess(),
        data: makeCanonicalData(),
        today: companyToday,
        gettingStarted: {
          dismissed: false,
          steps: {
            person: false,
            client: false,
            project: false,
            activity: false,
            scheduled: false,
          },
        },
        orientationDismissed: false,
        exampleDataAvailable: true,
      })
      .mockResolvedValueOnce({
        content: 'unchanged',
        revision: 2,
        access: makePlanningAccess(),
        today: companyToday,
        orientationDismissed: false,
      })
    const execute = vi.fn<PlanningTransport['execute']>((_context, execution) =>
      Promise.resolve({
        ...makeReceipt(execution.mutationId, 2),
        changes: {
          upserts: [
            {
              entity: 'resources',
              row: makeResource({
                id: 'person-1',
                companyId: context.companyId,
                kind: 'person',
                name: 'Ada Lovelace',
              }),
            },
          ],
          removed: [],
        },
      })
    )
    const h = createHarness({ execute, read })
    h.cache.setContext(context)
    await h.cache.refresh()
    expect(h.state().planning.gettingStarted?.steps.person).toBe(false)
    expect(h.state().planning.exampleDataAvailable).toBe(true)

    const draft = h.cache.begin()
    await h.cache.execute(draft, intent)
    expect(h.state().planning.revision).toBe(2)
    expect(h.state().planning.exampleDataAvailable).toBe(false)
    expect(h.state().planning.gettingStarted).toEqual({
      dismissed: false,
      steps: {
        person: true,
        client: false,
        project: false,
        activity: false,
        scheduled: false,
      },
    })
  })

  it('finalizes a contiguous write with receipt history in one request without a follow-up read', async () => {
    const person = makeResource({
      id: 'person-1',
      companyId: context.companyId,
      kind: 'person',
      name: 'Barbara Gordon',
    })
    const read = vi.fn<PlanningTransport['read']>().mockResolvedValueOnce({
      content: 'full',
      revision: 1,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
      gettingStarted: {
        dismissed: false,
        steps: {
          person: false,
          client: false,
          project: false,
          activity: false,
          scheduled: false,
        },
      },
      gettingStartedDismissed: false,
      orientationDismissed: false,
    })
    const execute = vi.fn<PlanningTransport['execute']>((_context, execution) =>
      Promise.resolve(
        makeReceipt(execution.mutationId, 2, {
          changes: {
            upserts: [{ entity: 'resources', row: person }],
            removed: [],
          },
          history: { canUndo: true, canRedo: false },
        })
      )
    )
    const h = createHarness({ execute, read })
    h.cache.setContext(context)
    await h.cache.refresh()
    const readsBefore = h.read.mock.calls.length

    const draft = h.cache.begin()
    await expect(h.cache.execute(draft, intent)).resolves.toMatchObject({ revision: 2 })

    expect(h.read).toHaveBeenCalledTimes(readsBefore)
    expect(h.state().data.resources).toEqual([person])
    expect(h.state().planning).toMatchObject({
      revision: 2,
      history: { canUndo: true, canRedo: false },
      phase: {
        kind: 'ready',
        lastWrite: { kind: 'acknowledged', mutationId: 'mutation-1', revision: 2 },
      },
      gettingStarted: {
        dismissed: false,
        steps: {
          person: true,
          client: false,
          project: false,
          activity: false,
          scheduled: false,
        },
      },
    })
  })

  it('finalizes undo and redo with receipt history without follow-up reads', async () => {
    const person = makeResource({
      id: 'person-1',
      companyId: context.companyId,
      kind: 'person',
      name: 'Dick Grayson',
    })
    const execute = vi.fn<PlanningTransport['execute']>(async (_context, execution) =>
      makeReceipt(execution.mutationId, 2, {
        changes: { upserts: [{ entity: 'resources', row: person }], removed: [] },
        history: { canUndo: true, canRedo: false },
      })
    )
    const undo = vi.fn<PlanningTransport['undo']>(async (_context, step) =>
      makeReceipt(step.mutationId, 3, {
        changes: { upserts: [], removed: [{ entity: 'resources', id: person.id }] },
        history: { canUndo: false, canRedo: true },
      })
    )
    const redo = vi.fn<PlanningTransport['redo']>(async (_context, step) =>
      makeReceipt(step.mutationId, 4, {
        changes: { upserts: [{ entity: 'resources', row: person }], removed: [] },
        history: { canUndo: true, canRedo: false },
      })
    )
    const h = createHarness({ execute, read: vi.fn<PlanningTransport['read']>(), undo, redo })
    h.cache.setContext(context)
    await h.readSnapshot({
      revision: 1,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })
    const readsBefore = h.read.mock.calls.length

    await h.cache.execute(h.cache.begin(), intent)
    await expect(h.cache.undo()).resolves.toBe(true)
    expect(h.state().data.resources).toEqual([])
    expect(h.state().planning).toMatchObject({
      revision: 3,
      history: { canUndo: false, canRedo: true },
      phase: { kind: 'ready', lastWrite: { kind: 'acknowledged', revision: 3 } },
    })

    await expect(h.cache.redo()).resolves.toBe(true)
    expect(h.state().data.resources).toEqual([person])
    expect(h.state().planning).toMatchObject({
      revision: 4,
      history: { canUndo: true, canRedo: false },
      phase: { kind: 'ready', lastWrite: { kind: 'acknowledged', revision: 4 } },
    })
    expect(h.read).toHaveBeenCalledTimes(readsBefore)
  })

  it("reads again after a write once the company's date has passed midnight", async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-06-03T23:59:00.000Z'))
      const read = vi.fn<PlanningTransport['read']>()
      const execute = vi.fn<PlanningTransport['execute']>(async (_context, execution) =>
        makeReceipt(execution.mutationId, 2, { history: { canUndo: true, canRedo: false } })
      )
      const h = createHarness({ execute, read })
      h.cache.setContext(context)
      await h.readSnapshot({
        revision: 1,
        access: makePlanningAccess(),
        data: makeCanonicalData({ timezone: 'Etc/GMT' }),
        today: companyToday,
      })
      const readsBefore = h.read.mock.calls.length
      vi.setSystemTime(new Date('2026-06-04T00:01:00.000Z'))
      read.mockResolvedValueOnce({
        content: 'unchanged',
        revision: 2,
        access: makePlanningAccess(),
        today: '2026-06-04',
      })

      await h.cache.execute(h.cache.begin(), intent)

      expect(h.read).toHaveBeenCalledTimes(readsBefore + 1)
      expect(h.state().planning).toMatchObject({ revision: 2, today: '2026-06-04' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('rejects a receipt with malformed history as unconfirmed and refreshes', async () => {
    const read = vi.fn<PlanningTransport['read']>()
    const execute = vi.fn<PlanningTransport['execute']>(
      async (_context, execution) =>
        ({
          ...makeReceipt(execution.mutationId, 2),
          history: { canUndo: 'yes', canRedo: false },
        }) as unknown as PlanningMutationSuccess
    )
    const h = createHarness({ execute, read })
    h.cache.setContext(context)
    await h.readSnapshot({
      revision: 1,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })
    const readsBefore = h.read.mock.calls.length

    await expect(h.cache.execute(h.cache.begin(), intent)).rejects.toMatchObject({
      uncertain: true,
    })
    expect(h.read).toHaveBeenCalledTimes(readsBefore + 1)
    expect(h.state().planning.phase).toMatchObject({
      kind: 'ready',
      lastWrite: { kind: 'unconfirmed', mutationId: 'mutation-1' },
    })
  })

  it('still refreshes on a non-contiguous revision even when the receipt carries history', async () => {
    const response = createDeferred<PlanningMutationSuccess>()
    const execute = vi.fn<PlanningTransport['execute']>(() => response.promise)
    const read = vi.fn<PlanningTransport['read']>()
    const h = createHarness({ execute, read })
    h.cache.setContext(context)
    await h.readSnapshot({
      revision: 1,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })

    const write = h.cache.execute(h.cache.begin(), intent)
    await h.readSnapshot({
      revision: 3,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })
    const readsBefore = h.read.mock.calls.length
    read.mockResolvedValueOnce({
      revision: 3,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })
    response.resolve(
      makeReceipt('mutation-1', 2, {
        history: { canUndo: true, canRedo: false },
      })
    )
    await write
    expect(h.read).toHaveBeenCalledTimes(readsBefore + 1)
    expect(h.state().planning.revision).toBe(3)
    expect(h.state().planning.phase.kind).toBe('ready')
  })

  it('aborts an older in-flight quiet read when a fast-path write advances the revision', async () => {
    const quietRead = createDeferred<PlanningSnapshot>()
    let quietSignal: AbortSignal | undefined
    const read = vi.fn<PlanningTransport['read']>((_context, signal) => {
      quietSignal = signal
      return quietRead.promise
    })
    const execute = vi.fn<PlanningTransport['execute']>(async (_context, execution) =>
      makeReceipt(execution.mutationId, 2, {
        history: { canUndo: true, canRedo: false },
      })
    )
    const h = createHarness({ execute, read })
    h.cache.setContext(context)
    await h.readSnapshot({
      revision: 1,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })

    const revalidation = h.cache.refresh({ quiet: true })
    await h.cache.execute(h.cache.begin(), intent)

    expect(quietSignal?.aborted).toBe(true)
    quietRead.resolve({
      revision: 1,
      access: makePlanningAccess(),
      data: makeCanonicalData(),
      today: companyToday,
    })
    await expect(revalidation).resolves.toBe(false)
    expect(h.state().planning).toMatchObject({
      revision: 2,
      phase: { kind: 'ready', lastWrite: { kind: 'acknowledged', revision: 2 } },
      history: { canUndo: true, canRedo: false },
    })
  })

  it('refreshes to pick up the server company date when a receipt updates company settings', async () => {
    const updatedCompany = makeCompany({
      id: context.companyId,
      timezone: 'Pacific/Honolulu',
    })
    const read = vi
      .fn<PlanningTransport['read']>()
      .mockResolvedValueOnce({
        content: 'full',
        revision: 1,
        access: makePlanningAccess(),
        data: makeCanonicalData(),
        today: '2026-06-08',
      })
      .mockResolvedValueOnce({
        content: 'unchanged',
        revision: 2,
        access: makePlanningAccess(),
        today: '2026-06-07',
        history: { canUndo: true, canRedo: false },
      })
    const execute = vi.fn<PlanningTransport['execute']>(async (_context, execution) =>
      makeReceipt(execution.mutationId, 2, {
        changes: {
          upserts: [{ entity: 'companies', row: updatedCompany }],
          removed: [],
        },
        history: { canUndo: true, canRedo: false },
      })
    )
    const h = createHarness({ execute, read })
    h.cache.setContext(context)
    await h.cache.refresh()

    await h.cache.execute(h.cache.begin(), {
      operation: 'settings.update',
      changes: { timezone: 'Pacific/Honolulu' },
    })

    expect(h.read).toHaveBeenCalledTimes(2)
    expect(h.state().planning.today).toBe('2026-06-07')
    expect(h.state().data.companies[0]?.timezone).toBe('Pacific/Honolulu')
  })

  it('propagates gettingStartedDismissed from an unchanged planning read across tabs', async () => {
    const read = vi
      .fn<PlanningTransport['read']>()
      .mockResolvedValueOnce({
        content: 'full',
        revision: 1,
        access: makePlanningAccess(),
        data: makeCanonicalData(),
        today: companyToday,
        gettingStarted: {
          dismissed: false,
          steps: {
            person: true,
            client: false,
            project: false,
            activity: false,
            scheduled: false,
          },
        },
        gettingStartedDismissed: false,
        orientationDismissed: false,
      })
      .mockResolvedValueOnce({
        content: 'unchanged',
        revision: 1,
        access: makePlanningAccess(),
        today: companyToday,
        gettingStartedDismissed: false,
        orientationDismissed: false,
      })
      .mockResolvedValueOnce({
        content: 'unchanged',
        revision: 1,
        access: makePlanningAccess(),
        today: companyToday,
        gettingStartedDismissed: true,
        orientationDismissed: false,
      })
    const h = createHarness({ execute: vi.fn<PlanningTransport['execute']>(), read })
    h.cache.setContext(context)
    await h.cache.refresh()
    const initialGettingStarted = h.state().planning.gettingStarted
    expect(initialGettingStarted?.dismissed).toBe(false)

    await h.cache.refresh({ quiet: true })
    expect(h.state().planning.gettingStarted).toBe(initialGettingStarted)

    await h.cache.refresh({ quiet: true })
    expect(h.state().planning.gettingStarted).toEqual({
      dismissed: true,
      steps: {
        person: true,
        client: false,
        project: false,
        activity: false,
        scheduled: false,
      },
    })
  })
})
