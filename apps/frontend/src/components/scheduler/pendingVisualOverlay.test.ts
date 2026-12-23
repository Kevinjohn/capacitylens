import { describe, expect, it } from 'vitest'
import type { PlanningIntent } from '@/api/planningContracts'
import type { PlanningPhase } from '@/data/planning/planningCacheTypes'
import { makeAllocation } from '@/test/fixtures'
import { applyPendingVisualOverlay } from './pendingVisualOverlay'
import { buildSchedulerModel } from './schedulerModel'
import { buildEmptyFilters } from '@/store/useStore'
import { days, end, geom, makeDataset, start } from '@/test/schedulerModelTestKit'

const COMPANY = 'acct-test'
const diana = makeAllocation({
  id: 'alloc-diana',
  companyId: COMPANY,
  resourceId: 'res-diana',
  startDate: '2026-06-01',
  endDate: '2026-06-05',
  hoursPerDay: 4,
})
const clark = makeAllocation({
  id: 'alloc-clark',
  companyId: COMPANY,
  resourceId: 'res-clark',
  startDate: '2026-06-08',
  endDate: '2026-06-12',
})
const confirmed = [diana, clark]

function writing(intent: PlanningIntent, committed = false): PlanningPhase {
  return {
    kind: 'writing',
    write: {
      kind: 'new',
      execution: { mutationId: 'mutation-1', baseRevision: 4, intent },
      ...(committed ? { commitment: { revision: 5 } } : {}),
    },
    readError: null,
  }
}

describe('applyPendingVisualOverlay', () => {
  it('returns the confirmed array itself when no write is in flight', () => {
    const phases: PlanningPhase[] = [
      { kind: 'idle' },
      { kind: 'loading', lastWrite: null },
      { kind: 'ready', lastWrite: null },
      {
        kind: 'ready',
        lastWrite: { kind: 'acknowledged', mutationId: 'mutation-1', revision: 5 },
      },
      {
        kind: 'ready',
        lastWrite: {
          kind: 'refused',
          mutationId: 'mutation-1',
          code: 'E_STALE_REVISION',
          error: 1,
        },
      },
      { kind: 'loading', lastWrite: { kind: 'unconfirmed', mutationId: 'mutation-1' } },
      { kind: 'failed', error: new Error('offline'), lastWrite: null },
    ]
    for (const phase of phases) {
      expect(applyPendingVisualOverlay(confirmed, phase, COMPANY)).toBe(confirmed)
    }
  })

  it('returns the confirmed array itself for a write that is not about one allocation', () => {
    const intents: PlanningIntent[] = [
      { operation: 'timeOff.delete', id: 'to-1' },
      { operation: 'allocation.deleteGroup', ids: ['alloc-diana'] },
      { operation: 'allocation.delete', id: 'alloc-unknown' },
    ]
    for (const intent of intents) {
      expect(applyPendingVisualOverlay(confirmed, writing(intent), COMPANY)).toBe(confirmed)
    }
  })

  it('draws every restored bar where it stood while Undo is saving', () => {
    const restored = ['2026-07-04', '2026-08-04'].map((startDate, index) => ({
      id: `00000000-0000-4000-8000-00000000000${index}`,
      resourceId: diana.resourceId,
      activityId: diana.activityId,
      startDate,
      endDate: startDate,
      hoursPerDay: 8,
      status: 'confirmed' as const,
    }))
    const drawn = applyPendingVisualOverlay(
      confirmed,
      writing({ operation: 'allocation.restoreGroup', allocations: restored }),
      COMPANY
    )
    expect(drawn.slice(0, confirmed.length)).toEqual(confirmed)
    expect(drawn.slice(confirmed.length)).toMatchObject(
      restored.map((row) => ({ ...row, isPending: true }))
    )
  })

  it('moves an updated bar to the dates, resource and hours it sends and marks it pending', () => {
    const drawn = applyPendingVisualOverlay(
      confirmed,
      writing({
        operation: 'allocation.update',
        id: 'alloc-diana',
        changes: {
          resourceId: 'res-clark',
          startDate: '2026-06-03',
          endDate: '2026-06-09',
          hoursPerDay: 6,
        },
      }),
      COMPANY
    )
    expect(drawn[0]).toEqual({
      ...diana,
      resourceId: 'res-clark',
      startDate: '2026-06-03',
      endDate: '2026-06-09',
      hoursPerDay: 6,
      isPending: true,
    })
    expect(drawn[1]).toBe(clark)
    // The confirmed row is never changed.
    expect(diana.startDate).toBe('2026-06-01')
    expect(diana).not.toHaveProperty('isPending')
  })

  it('keeps the fields an update does not send', () => {
    const drawn = applyPendingVisualOverlay(
      confirmed,
      writing({
        operation: 'allocation.update',
        id: 'alloc-diana',
        changes: { endDate: '2026-06-04' },
      }),
      COMPANY
    )
    expect(drawn[0]).toEqual({ ...diana, endDate: '2026-06-04', isPending: true })
  })

  it('moves a reassigned bar to its target row and dates, keeping its confirmed hours', () => {
    const drawn = applyPendingVisualOverlay(
      confirmed,
      writing({
        operation: 'allocation.reassign',
        id: 'alloc-diana',
        resourceId: 'res-clark',
        startDate: '2026-06-02',
        endDate: '2026-06-06',
      }),
      COMPANY
    )
    expect(drawn[0]).toEqual({
      ...diana,
      resourceId: 'res-clark',
      startDate: '2026-06-02',
      endDate: '2026-06-06',
      isPending: true,
    })
    expect(drawn[1]).toBe(clark)
  })

  it('adds a pending bar for a created allocation', () => {
    const drawn = applyPendingVisualOverlay(
      confirmed,
      writing({
        operation: 'allocation.create',
        allocation: {
          id: 'alloc-new',
          resourceId: 'res-diana',
          activityId: 'act-1',
          startDate: '2026-06-15',
          endDate: '2026-06-16',
          hoursPerDay: 3,
          status: 'tentative',
        },
      }),
      COMPANY
    )
    expect(drawn.slice(0, 2)).toEqual(confirmed)
    expect(drawn[2]).toEqual({
      id: 'alloc-new',
      companyId: COMPANY,
      createdAt: '',
      updatedAt: '',
      resourceId: 'res-diana',
      activityId: 'act-1',
      projectId: null,
      seriesId: null,
      startDate: '2026-06-15',
      endDate: '2026-06-16',
      hoursPerDay: 3,
      status: 'tentative',
      note: null,
      task: null,
      ignoreWorkingDays: null,
      isPending: true,
    })
  })

  it('marks, rather than repeats, a created row the receipt has already added', () => {
    const drawn = applyPendingVisualOverlay(
      confirmed,
      writing(
        {
          operation: 'allocation.create',
          allocation: { ...diana, activityId: 'act-1', projectId: null },
        },
        true
      ),
      COMPANY
    )
    expect(drawn).toHaveLength(2)
    expect(drawn[0]).toEqual({ ...diana, isPending: true })
  })

  it('marks a deleted bar pending instead of removing it', () => {
    const drawn = applyPendingVisualOverlay(
      confirmed,
      writing({ operation: 'allocation.delete', id: 'alloc-clark' }),
      COMPANY
    )
    expect(drawn).toEqual([diana, { ...clark, isPending: true }])
    expect(drawn[0]).toBe(diana)
  })

  it('marks the occurrence and every later one of its series for a future-scope delete', () => {
    const first = makeAllocation({ id: 's1', seriesId: 'series', startDate: '2026-06-01' })
    const second = makeAllocation({ id: 's2', seriesId: 'series', startDate: '2026-06-08' })
    const third = makeAllocation({ id: 's3', seriesId: 'series', startDate: '2026-06-15' })
    const other = makeAllocation({ id: 'o1', seriesId: 'other', startDate: '2026-06-15' })
    const drawn = applyPendingVisualOverlay(
      [first, second, third, other],
      writing({ operation: 'allocation.delete', id: 's2', scope: 'future' }),
      COMPANY
    )
    expect(drawn.map((row) => row.isPending === true)).toEqual([false, true, true, false])
  })

  it('marks only the named occurrence for a delete without future scope', () => {
    const first = makeAllocation({ id: 's1', seriesId: 'series', startDate: '2026-06-01' })
    const second = makeAllocation({ id: 's2', seriesId: 'series', startDate: '2026-06-08' })
    const drawn = applyPendingVisualOverlay(
      [first, second],
      writing({ operation: 'allocation.delete', id: 's1' }),
      COMPANY
    )
    expect(drawn.map((row) => row.isPending === true)).toEqual([true, false])
  })

  it('draws a pending bar on the row it moves to, and only that bar as pending', () => {
    const data = makeDataset()
    const allocations = applyPendingVisualOverlay(
      data.allocations,
      writing({
        operation: 'allocation.reassign',
        id: 'a1',
        resourceId: 'r2',
        startDate: '2026-06-02',
        endDate: '2026-06-03',
      }),
      'acct-test'
    )
    const rows = buildSchedulerModel({
      data: { ...data, allocations },
      geom,
      days,
      visibleWindow: { start, end },
      capacity: null,
      filters: buildEmptyFilters(),
      preferences: { disciplinesEnabled: true, placeholdersEnabled: true, externalEnabled: true },
    }).flatMap((group) => group.rows)
    const barsOf = (resourceId: string) =>
      rows
        .find((row) => row.resource.id === resourceId)
        ?.bars.map((bar) => [bar.allocation.id, bar.isPending === true, bar.x])
    expect(barsOf('r1')).toEqual([['a2', false, geom.getDateX('2026-06-03')]])
    expect(barsOf('r2')).toEqual(
      expect.arrayContaining([
        ['a1', true, geom.getDateX('2026-06-02')],
        ['a3', false, geom.getDateX('2026-06-01')],
      ])
    )
  })
})
