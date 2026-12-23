import { beforeEach, describe, expect, it } from 'vitest'
import { makeAllocation, makeResourceDraft, resetStoreWithCompany } from '@/test/fixtures'
import { requireCreated } from '@/test/requireCreated'
import { makeReceipt } from '@/test/planning/makeReceipt'
import { queuePlanningPatch } from '@/test/planning/queuePlanningPatch'
import { getStubPlanningTransport } from '@/test/planningTransportHandle'
import type { Allocation, AppData } from '@capacitylens/shared/types/entities'
import { useStore } from './useStore'

const state = () => useStore.getState()
const NO_HISTORY = { canUndo: false, canRedo: false }
/** Later than any timestamp the stub gives a row while a test runs. */
const LATER = '2030-01-01T00:00:00.000Z'

beforeEach(async () => resetStoreWithCompany())

async function createBooking() {
  const resource = await requireCreated(state().addResource(makeResourceDraft()))
  const activity = await requireCreated(state().addActivity({ name: 'Design', kind: 'internal' }))
  const allocation = requireCreated(
    await state().addAllocation({
      resourceId: resource.id,
      activityId: activity.id,
      startDate: '2026-06-01',
      endDate: '2026-06-05',
      hoursPerDay: 8,
      status: 'confirmed',
    })
  )
  return { id: allocation.id, resource, activity }
}

const readStart = (id: string) => state().data.allocations.find((row) => row.id === id)?.startDate
const moveTo = (id: string, startDate: string) => state().updateAllocation(id, { startDate })

/** The company's rows after a colleague changed one booking. */
const changedByColleague = (id: string, changes: Partial<Allocation>): AppData => ({
  ...state().data,
  allocations: state().data.allocations.map((row) =>
    row.id === id ? { ...row, ...changes, updatedAt: LATER } : row
  ),
})

describe('several schedule history steps on one row', () => {
  it('undoes and redoes a create and two moves of one booking, twice over', async () => {
    const { id } = await createBooking()
    await moveTo(id, '2026-06-02')
    await moveTo(id, '2026-06-03')

    for (let round = 0; round < 2; round += 1) {
      const starts: Array<string | undefined> = []
      for (const step of ['undo', 'undo', 'undo', 'redo', 'redo', 'redo']) {
        await (step === 'undo' ? state().undoSchedule() : state().redoSchedule())
        starts.push(readStart(id))
      }
      expect(starts).toEqual([
        '2026-06-02',
        '2026-06-01',
        undefined,
        '2026-06-01',
        '2026-06-02',
        '2026-06-03',
      ])
    }
  })

  it('undoes and redoes a create and two edits of one time-off entry', async () => {
    const resource = await requireCreated(state().addResource(makeResourceDraft()))
    const { id } = requireCreated(
      await state().addTimeOff({
        resourceId: resource.id,
        startDate: '2026-06-01',
        endDate: '2026-06-05',
        type: 'holiday',
      })
    )
    await state().updateTimeOff(id, { endDate: '2026-06-04' })
    await state().updateTimeOff(id, { type: 'sick' })

    const rows: unknown[] = []
    for (const step of ['undo', 'undo', 'undo', 'redo', 'redo', 'redo']) {
      await (step === 'undo' ? state().undoSchedule() : state().redoSchedule())
      const row = state().data.timeOff.find((entry) => entry.id === id)
      rows.push(row && [row.endDate, row.type])
    }
    expect(rows).toEqual([
      ['2026-06-04', 'holiday'],
      ['2026-06-05', 'holiday'],
      undefined,
      ['2026-06-05', 'holiday'],
      ['2026-06-04', 'holiday'],
      ['2026-06-04', 'sick'],
    ])
  })

  it('undoes and redoes a repeat and an edit of one occurrence, twice over', async () => {
    const { resource, activity } = await createBooking()
    queuePlanningPatch((execution) => {
      if (execution.intent.operation !== 'allocation.createGroup') {
        throw new Error('Expected a repeat.')
      }
      const { allocation } = execution.intent
      return {
        upserts: ['2026-07-04', '2026-08-04', '2026-09-04'].map((startDate, index) => ({
          entity: 'allocations' as const,
          row: makeAllocation({
            id: index === 0 ? allocation.id : `00000000-0000-4000-8000-00000000000${index}`,
            companyId: state().activeCompanyId ?? '',
            resourceId: resource.id,
            activityId: activity.id,
            seriesId: 'series-1',
            startDate,
            endDate: startDate,
          }),
        })),
        removed: [],
      }
    })
    const [, second] = requireCreated(
      await state().addRepeatedAllocation(
        {
          resourceId: resource.id,
          activityId: activity.id,
          startDate: '2026-07-04',
          endDate: '2026-07-04',
          hoursPerDay: 8,
          status: 'confirmed',
        },
        { pattern: { kind: 'monthly-date' }, until: '2026-09-04' }
      )
    )
    if (!second) throw new Error('Expected a second occurrence.')
    await state().updateAllocation(second.id, { endDate: '2026-08-05' })

    const readSeries = () =>
      state()
        .data.allocations.filter((row) => row.seriesId === 'series-1')
        .map((row) => [row.id === second.id, row.endDate])
        .sort((left, right) => String(left[1]).localeCompare(String(right[1])))
    const created = [
      [false, '2026-07-04'],
      [true, '2026-08-04'],
      [false, '2026-09-04'],
    ]
    const edited = [
      [false, '2026-07-04'],
      [true, '2026-08-05'],
      [false, '2026-09-04'],
    ]
    for (let round = 0; round < 2; round += 1) {
      const seen: unknown[] = []
      for (const step of ['undo', 'undo', 'redo', 'redo']) {
        await (step === 'undo' ? state().undoSchedule() : state().redoSchedule())
        seen.push(readSeries())
      }
      expect(seen).toEqual([created, [], created, edited])
    }
  })

  it('restores a deleted booking with a short imported id, then undoes the move before it', async () => {
    const { id: uuid } = await createBooking()
    const row = state().data.allocations.find((item) => item.id === uuid)
    if (!row) throw new Error('Expected the booking.')
    getStubPlanningTransport().updateSource({
      ...state().data,
      allocations: [{ ...row, id: 'al-1' }],
    })
    await state().refreshPlanning()
    await moveTo('al-1', '2026-06-02')
    await state().deleteAllocation('al-1')
    expect(state().data.allocations).toEqual([])

    const starts: unknown[] = []
    for (const step of ['undo', 'undo', 'redo', 'redo']) {
      await (step === 'undo' ? state().undoSchedule() : state().redoSchedule())
      starts.push(state().data.allocations.map((item) => item.startDate))
    }
    expect(starts).toEqual([['2026-06-02'], ['2026-06-01'], ['2026-06-02'], []])
  })

  it('ignores a second Undo pressed while the first is saving, then takes the next one', async () => {
    const { id } = await createBooking()
    await moveTo(id, '2026-06-02')
    await moveTo(id, '2026-06-03')
    const sent = getStubPlanningTransport().calls.length

    await expect(Promise.all([state().undoSchedule(), state().undoSchedule()])).resolves.toEqual([
      true,
      false,
    ])
    expect(getStubPlanningTransport().calls).toHaveLength(sent + 1)
    expect(readStart(id)).toBe('2026-06-02')

    await expect(state().undoSchedule()).resolves.toBe(true)
    expect(readStart(id)).toBe('2026-06-01')
  })
})

describe('schedule history and changes made elsewhere', () => {
  it('refuses to undo over a colleague’s change this page has not read', async () => {
    const { id } = await createBooking()
    await moveTo(id, '2026-06-02')
    getStubPlanningTransport().updateSource(changedByColleague(id, { startDate: '2026-06-04' }))

    await expect(state().undoSchedule()).rejects.toMatchObject({ code: 'E_STALE_REVISION' })
    expect(readStart(id)).toBe('2026-06-04')
    expect(state().scheduleHistory).toEqual(NO_HISTORY)
  })

  it('refuses to delete a group again when a colleague changed one of its bookings', async () => {
    const { id, resource, activity } = await createBooking()
    const other = requireCreated(
      await state().addAllocation({
        resourceId: resource.id,
        activityId: activity.id,
        startDate: '2026-06-08',
        endDate: '2026-06-08',
        hoursPerDay: 8,
        status: 'confirmed',
      })
    )
    await state().sendPlanningIntent({
      intent: { operation: 'allocation.deleteGroup', ids: [id, other.id] },
    })
    await state().undoSchedule()
    getStubPlanningTransport().updateSource(changedByColleague(other.id, { note: 'Theirs' }))

    await expect(state().redoSchedule()).rejects.toMatchObject({ code: 'E_STALE_REVISION' })
    expect(
      state()
        .data.allocations.map((row) => row.id)
        .sort()
    ).toEqual([id, other.id].sort())
  })

  it('clears once this page reads a colleague’s change that detached the booking', async () => {
    const { id } = await createBooking()
    await moveTo(id, '2026-06-02')
    getStubPlanningTransport().updateSource(changedByColleague(id, { projectId: null }))

    await state().refreshPlanning()

    expect(state().scheduleHistory).toEqual(NO_HISTORY)
    await expect(state().undoSchedule()).resolves.toBe(false)
  })

  it('keeps no Undo for a move whose confirming read already carries a colleague’s change', async () => {
    const { id } = await createBooking()
    const transport = getStubPlanningTransport()
    const release = transport.holdNextRead()
    // A receipt that skips a revision makes the page read again before the move settles.
    transport.respondNext(
      (execution) => makeReceipt(execution.mutationId, (execution.baseRevision ?? 0) + 2),
      undefined,
      () => ({
        upserts: state()
          .data.allocations.filter((row) => row.id === id)
          .map((row) => ({
            entity: 'allocations' as const,
            row: { ...row, startDate: '2026-06-02', updatedAt: '2029-01-01T00:00:00.000Z' },
          })),
        removed: [],
      })
    )
    const reads = transport.reads.length
    const moved = moveTo(id, '2026-06-02')
    await expect.poll(() => transport.reads.length).toBe(reads + 1)
    transport.updateSource(changedByColleague(id, { startDate: '2026-06-04' }))
    release()
    await moved

    expect(readStart(id)).toBe('2026-06-04')
    expect(state().scheduleHistory).toEqual(NO_HISTORY)
  })

  it('clears when a change to the activity rewrites its bookings', async () => {
    const { id, activity } = await createBooking()
    await moveTo(id, '2026-06-02')
    queuePlanningPatch(() => ({
      upserts: state().data.allocations.map((row) => ({
        entity: 'allocations' as const,
        row: { ...row, projectId: null, updatedAt: LATER },
      })),
      removed: [],
    }))

    await state().updateActivity(activity.id, { name: 'Research' })

    expect(state().scheduleHistory).toEqual(NO_HISTORY)
  })

  it('survives a rename that leaves the bookings alone', async () => {
    const { id, activity } = await createBooking()
    await moveTo(id, '2026-06-02')

    await state().updateActivity(activity.id, { name: 'Research' })

    expect(state().scheduleHistory).toEqual({ canUndo: true, canRedo: false })
  })

  // The archived row holds no booking here: the last one may have been moved off it, and Undo would
  // move it back.
  it.each(['resources', 'activities', 'projects'] as const)(
    'clears when one of the %s is archived',
    async (entity) => {
      const { id } = await createBooking()
      const client = requireCreated(await state().addClient({ name: 'Acme', color: '#3b82f6' }))
      const createSpare = {
        resources: async () =>
          requireCreated(await state().addResource(makeResourceDraft({ name: 'Spare' }))),
        activities: async () =>
          requireCreated(await state().addActivity({ name: 'Spare', kind: 'internal' })),
        projects: async () =>
          requireCreated(
            await state().addProject({ name: 'Spare', clientId: client.id, color: '#3b82f6' })
          ),
      }
      const archived = await createSpare[entity]()
      await moveTo(id, '2026-06-02')
      expect(state().scheduleHistory.canUndo).toBe(true)

      queuePlanningPatch(() => ({ upserts: [], removed: [{ entity, id: archived.id }] }))
      await state().sendPlanningIntent({
        intent:
          entity === 'resources'
            ? { operation: 'resource.archive', id: archived.id }
            : { operation: 'catalogue.archive', entity: { entity, id: archived.id } },
      })

      expect(state().scheduleHistory).toEqual(NO_HISTORY)
    }
  )
})
