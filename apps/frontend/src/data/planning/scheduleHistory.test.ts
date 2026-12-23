import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  buildScheduleHistoryEntry,
  createScheduleHistory,
  MAX_SCHEDULE_HISTORY,
} from './scheduleHistory'
import type { PlanningIntent, PlanningMutationSuccess } from '@/api/planningContracts'
import {
  loadPlanningData,
  makeAllocation,
  makeAppData,
  makeCompany,
  makeResourceDraft,
  makeTimeOff,
  resetStoreWithCompany,
} from '@/test/fixtures'
import { requireCreated } from '@/test/requireCreated'
import { makeCanonicalData, makeReceipt } from '@/test/planning/planningCacheTestKit'
import { useStore } from '@/store/useStore'
import { subscribePlanningRefresh } from '@/store/planningRefresh'

describe('scheduleHistory helpers', () => {
  it('builds reversible entries for allocation and time-off mutations and skips non-schedule edits', () => {
    const alloc = makeAllocation({
      id: 'alloc-1',
      resourceId: 'res-1',
      startDate: '2026-06-01',
      endDate: '2026-06-05',
      hoursPerDay: 8,
    })
    const updatedAlloc = { ...alloc, startDate: '2026-06-08', endDate: '2026-06-12' }
    const timeOff = makeTimeOff({
      id: 'to-1',
      resourceId: 'res-1',
      startDate: '2026-07-01',
      endDate: '2026-07-03',
      type: 'holiday',
    })

    const beforeData = { ...makeCanonicalData(), allocations: [alloc], timeOff: [timeOff] }
    const afterUpdateData = {
      ...makeCanonicalData(),
      allocations: [updatedAlloc],
      timeOff: [timeOff],
    }
    const receipt: PlanningMutationSuccess = {
      ...makeReceipt('m-1', 2),
      changes: {
        upserts: [{ entity: 'allocations', row: updatedAlloc }],
        removed: [],
      },
    }

    const updateBuilt = buildScheduleHistoryEntry(
      {
        operation: 'allocation.update',
        id: 'alloc-1',
        changes: { startDate: '2026-06-08', endDate: '2026-06-12' },
      },
      beforeData,
      afterUpdateData,
      receipt
    )
    expect(updateBuilt?.entry).toEqual({
      undo: {
        operation: 'allocation.update',
        id: 'alloc-1',
        changes: { startDate: '2026-06-01', endDate: '2026-06-05' },
      },
      redo: {
        operation: 'allocation.update',
        id: 'alloc-1',
        changes: { startDate: '2026-06-08', endDate: '2026-06-12' },
      },
    })

    const deleteReceipt: PlanningMutationSuccess = {
      ...makeReceipt('m-2', 3),
      changes: {
        upserts: [],
        removed: [{ entity: 'timeOff', id: 'to-1' }],
      },
    }
    const deleteBuilt = buildScheduleHistoryEntry(
      { operation: 'timeOff.delete', id: 'to-1' },
      beforeData,
      { ...makeCanonicalData(), allocations: [alloc], timeOff: [] },
      deleteReceipt
    )
    // Legacy non-UUID IDs receive a fresh UUID shared across undo (restore) and redo (delete).
    const undo = deleteBuilt?.entry.undo
    if (undo?.operation !== 'timeOff.restoreGroup') throw new Error('Expected a time-off restore.')
    const [restored] = undo.timeOff
    expect(restored?.id).toMatch(/^[0-9a-f-]{36}$/i)
    // Empty time-off notes must be omitted (not sent as null) so Editors can undo time-off deletes.
    expect(restored && 'note' in restored).toBe(false)
    expect(deleteBuilt?.idRemaps).toEqual([['to-1', restored?.id]])
    expect(deleteBuilt?.entry.redo).toEqual({
      operation: 'timeOff.deleteGroup',
      ids: [restored?.id],
    })

    const settingsIntent: PlanningIntent = {
      operation: 'settings.update',
      changes: { timezone: 'Europe/London' },
    }
    expect(buildScheduleHistoryEntry(settingsIntent, beforeData, beforeData, receipt)).toBeNull()

    const repeatIntent: PlanningIntent = {
      operation: 'allocation.createGroup',
      allocation: {
        id: 'alloc-r1',
        resourceId: 'res-1',
        activityId: 'act-1',
        projectId: null,
        startDate: '2026-06-08',
        endDate: '2026-06-08',
        hoursPerDay: 8,
        status: 'confirmed',
      },
      repeat: { pattern: { kind: 'weeks', interval: 1 }, until: '2026-06-22' },
    }
    const repeatReceipt: PlanningMutationSuccess = {
      ...makeReceipt('m-3', 4),
      changes: {
        upserts: [
          { entity: 'allocations', row: makeAllocation({ id: 'alloc-r1' }) },
          { entity: 'allocations', row: makeAllocation({ id: 'alloc-r2' }) },
        ],
        removed: [],
      },
    }
    const repeatBuilt = buildScheduleHistoryEntry(
      repeatIntent,
      beforeData,
      beforeData,
      repeatReceipt
    )
    // Redo puts back the same rows. Sending the repeat again would give the later ones new ids.
    expect(repeatBuilt?.entry).toMatchObject({
      undo: { operation: 'allocation.deleteGroup', ids: ['alloc-r1', 'alloc-r2'] },
      redo: {
        operation: 'allocation.restoreGroup',
        allocations: [{ id: 'alloc-r1' }, { id: 'alloc-r2' }],
      },
    })
  })

  it('restores a deleted repeat occurrence into its series on undo', () => {
    const occurrence = makeAllocation({
      id: '0b9f3a52-6c1e-4a8e-9a43-0d6c2f1e7b10',
      seriesId: 'series-1',
    })
    const built = buildScheduleHistoryEntry(
      { operation: 'allocation.deleteGroup', ids: [occurrence.id] },
      { ...makeCanonicalData(), allocations: [occurrence] },
      makeCanonicalData(),
      {
        ...makeReceipt('m-series', 2),
        changes: { upserts: [], removed: [{ entity: 'allocations', id: occurrence.id }] },
      }
    )
    expect(built?.entry.undo).toMatchObject({
      operation: 'allocation.restoreGroup',
      allocations: [{ id: occurrence.id, seriesId: 'series-1' }],
    })
  })

  it('caps the undo stack at MAX_SCHEDULE_HISTORY, remaps legacy IDs, and clears redo on a new edit', () => {
    const history = createScheduleHistory()
    const deleting = (id: string) => ({ operation: 'allocation.deleteGroup' as const, ids: [id] })
    const moving = (id: string, startDate: string) => ({
      operation: 'allocation.update' as const,
      id,
      changes: { startDate },
    })
    for (let index = 1; index <= MAX_SCHEDULE_HISTORY + 3; index += 1) {
      history.record({ undo: deleting(`alloc-${index}`), redo: deleting(`alloc-${index}`) })
    }

    let undone = 0
    for (let entry = history.peek('undo'); entry; entry = history.peek('undo')) {
      history.commitStep('undo', entry)
      undone += 1
    }
    expect(undone).toBe(MAX_SCHEDULE_HISTORY)
    expect(history.snapshot()).toEqual({ canUndo: false, canRedo: true })

    // A fresh edit wipes the redo stack and remaps any earlier entries referencing a legacy ID.
    history.record({
      undo: moving('legacy-1', '2026-06-01'),
      redo: moving('legacy-1', '2026-06-02'),
    })
    const latest = { undo: deleting('uuid-replacement'), redo: deleting('uuid-replacement') }
    history.record(latest, [['legacy-1', 'uuid-replacement']])
    history.commitStep('undo', latest)
    expect(history.peek('undo')?.undo).toEqual(moving('uuid-replacement', '2026-06-01'))

    // A step that settles after history moved on takes nothing with it.
    expect(history.commitStep('undo', latest)).toEqual({ canUndo: true, canRedo: true })

    expect(history.clear()).toEqual({ canUndo: false, canRedo: false })
  })
})

describe('store schedule undo and redo', () => {
  let detachPlanningRefresh = () => {}

  beforeEach(async () => {
    detachPlanningRefresh = subscribePlanningRefresh()
    await resetStoreWithCompany()
  })

  afterEach(() => detachPlanningRefresh())

  it('undoes and redoes schedule drags and time-off changes and clears history on company switch', async () => {
    const resource = await requireCreated(useStore.getState().addResource(makeResourceDraft()))
    const activity = await requireCreated(
      useStore.getState().addActivity({ name: 'Design', kind: 'internal' })
    )
    expect(useStore.getState().scheduleHistory).toEqual({ canUndo: false, canRedo: false })

    const allocation = requireCreated(
      await useStore.getState().addAllocation({
        resourceId: resource.id,
        activityId: activity.id,
        startDate: '2026-06-01',
        endDate: '2026-06-05',
        hoursPerDay: 8,
        status: 'confirmed',
      })
    )
    expect(useStore.getState().scheduleHistory).toEqual({ canUndo: true, canRedo: false })

    await useStore
      .getState()
      .updateAllocation(allocation.id, { startDate: '2026-06-08', endDate: '2026-06-12' })
    expect(
      useStore.getState().data.allocations.find((row) => row.id === allocation.id)?.startDate
    ).toBe('2026-06-08')

    // Undo restores the previous week.
    await expect(useStore.getState().undoSchedule()).resolves.toBe(true)
    expect(
      useStore.getState().data.allocations.find((row) => row.id === allocation.id)?.startDate
    ).toBe('2026-06-01')
    expect(useStore.getState().scheduleHistory).toEqual({ canUndo: true, canRedo: true })

    // Redo moves it back forward.
    await expect(useStore.getState().redoSchedule()).resolves.toBe(true)
    expect(
      useStore.getState().data.allocations.find((row) => row.id === allocation.id)?.startDate
    ).toBe('2026-06-08')
    expect(useStore.getState().scheduleHistory).toEqual({ canUndo: true, canRedo: false })

    // Switching companies clears client-side schedule history.
    const otherCompany = makeCompany({ id: 'stark', name: 'Stark Industries' })
    const currentCompany = useStore.getState().data.companies[0]
    if (!currentCompany) throw new Error('Expected current company')
    loadPlanningData(
      makeAppData({
        companies: [currentCompany, otherCompany],
      })
    )
    useStore.getState().setActiveCompany(otherCompany.id)
    expect(useStore.getState().scheduleHistory).toEqual({ canUndo: false, canRedo: false })
  })
})
