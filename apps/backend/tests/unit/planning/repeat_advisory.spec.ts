import { test } from '@japa/runner'
import type { TimeOff, Closure } from '@capacitylens/shared/types/entities'
import { generateRepeatingStartDates } from '@capacitylens/shared/lib/repeatingDates'
import { buildRepeatedAllocationDrafts } from '@capacitylens/shared/lib/repeatingOccurrences'
import {
  baseDraft,
  fullResource,
  repeatContext,
  repeatingAllocationAdvisory,
  type AllocationDraft,
} from '#tests/helpers/unit/repeat_advisory'

test.group('repeatingAllocationAdvisory', () => {
  test('accepts transient drafts and counts existing-load plus internal generated conflicts', ({
    assert,
  }) => {
    const drafts = [
      baseDraft({ startDate: '2026-06-01', endDate: '2026-06-10', hoursPerDay: 5 }),
      baseDraft({ startDate: '2026-06-08', endDate: '2026-06-12', hoursPerDay: 5 }),
    ]
    const existing: AllocationDraft[] = [
      baseDraft({ startDate: '2026-06-01', endDate: '2026-06-01', hoursPerDay: 4 }),
    ]
    assert.deepEqual(
      repeatingAllocationAdvisory({
        resource: fullResource(),
        existingLoad: existing,
        timeOff: [],
        proposedDrafts: drafts,
        closures: [],
      }),
      {
        overCapacityAllocations: 2,
        timeOffAllocations: 0,
        nonEffectiveStartAllocations: 0,
      }
    )
  })

  test('attributes existing load to the drafts whose window it actually covers', ({ assert }) => {
    // The batch shares one day→hours bucket across every draft, so existing load has to stay
    // pinned to its own dates: an allocation sitting only in the last draft's week must not make
    // the first draft read as over, and vice versa.
    const drafts = [
      baseDraft({ startDate: '2026-06-01', endDate: '2026-06-01', hoursPerDay: 5 }),
      baseDraft({ startDate: '2026-06-15', endDate: '2026-06-15', hoursPerDay: 5 }),
    ]
    const lateOnly: AllocationDraft[] = [
      baseDraft({ startDate: '2026-06-15', endDate: '2026-06-15', hoursPerDay: 4 }),
    ]
    assert.deepEqual(
      repeatingAllocationAdvisory({
        resource: fullResource(),
        existingLoad: lateOnly,
        timeOff: [],
        proposedDrafts: drafts,
        closures: [],
      }),
      {
        overCapacityAllocations: 1,
        timeOffAllocations: 0,
        nonEffectiveStartAllocations: 0,
      }
    )

    assert.deepEqual(
      repeatingAllocationAdvisory({
        resource: fullResource(),
        existingLoad: lateOnly,
        timeOff: [],
        proposedDrafts: drafts.slice(0, 1),
        closures: [],
      }),
      {
        overCapacityAllocations: 0,
        timeOffAllocations: 0,
        nonEffectiveStartAllocations: 0,
      }
    )
  })
})

test.group('repeatingAllocationAdvisory load accounting', () => {
  test('does not double-count existing load across the drafts of one batch', ({ assert }) => {
    // Each draft is advised against the existing load once (plus the drafts before it). A bucket
    // that re-added the same allocation per draft would push the later occurrences over.
    const drafts = [
      baseDraft({ startDate: '2026-06-01', endDate: '2026-06-01', hoursPerDay: 4 }),
      baseDraft({ startDate: '2026-06-02', endDate: '2026-06-02', hoursPerDay: 4 }),
      baseDraft({ startDate: '2026-06-03', endDate: '2026-06-03', hoursPerDay: 4 }),
    ]
    const existing: AllocationDraft[] = [
      baseDraft({ startDate: '2026-06-01', endDate: '2026-06-05', hoursPerDay: 4 }),
    ]
    assert.deepEqual(
      repeatingAllocationAdvisory({
        resource: fullResource(),
        existingLoad: existing,
        timeOff: [],
        proposedDrafts: drafts,
        closures: [],
      }),
      {
        overCapacityAllocations: 0,
        timeOffAllocations: 0,
        nonEffectiveStartAllocations: 0,
      }
    )
  })

  test('counts allocations overlapping time off once and keeps categories independent', ({
    assert,
  }) => {
    const timeOff: TimeOff[] = [
      {
        id: 'to1',
        companyId: 'a1',
        createdAt: 't',
        updatedAt: 't',
        resourceId: 'r1',
        startDate: '2026-06-02',
        endDate: '2026-06-09',
        type: 'holiday',
        note: null,
      },
    ]
    const drafts = [
      baseDraft({ startDate: '2026-06-01', endDate: '2026-06-03', hoursPerDay: 8 }),
      baseDraft({ startDate: '2026-06-08', endDate: '2026-06-10', hoursPerDay: 8 }),
    ]
    assert.deepEqual(
      repeatingAllocationAdvisory({
        resource: fullResource(),
        existingLoad: [],
        timeOff,
        proposedDrafts: drafts,
        closures: [],
      }),
      {
        overCapacityAllocations: 0,
        timeOffAllocations: 2,
        nonEffectiveStartAllocations: 0,
      }
    )
  })
})

test.group('repeatingAllocationAdvisory schedule exceptions', () => {
  test('creates later occurrences on company closures and counts them in the overlap advisory', ({
    assert,
  }) => {
    const drafts = buildRepeatedAllocationDrafts(
      baseDraft({ startDate: '2026-06-01', endDate: '2026-06-01' }),
      ['2026-06-01', '2026-06-08', '2026-06-15'],
      repeatContext({ schedulingMode: 'hourly', daysOver: 1 })
    )
    const companyClosure: Closure[] = [
      {
        id: 'company-closure',
        companyId: 'a1',
        createdAt: 't',
        updatedAt: 't',
        name: 'Company shutdown',
        startDate: '2026-06-08',
        endDate: '2026-06-08',
      },
    ]

    assert.deepEqual(
      drafts.map((draft) => draft.startDate),
      ['2026-06-01', '2026-06-08', '2026-06-15']
    )
    assert.deepEqual(
      repeatingAllocationAdvisory({
        resource: fullResource(),
        existingLoad: [],
        timeOff: [],
        proposedDrafts: drafts,
        closures: companyClosure,
      }),
      {
        overCapacityAllocations: 0,
        timeOffAllocations: 1,
        nonEffectiveStartAllocations: 0,
      }
    )
  })
})

test.group('repeatingAllocationAdvisory half-day capacity', () => {
  test('uses the fixed four-hour half-day boundary for every repeated occurrence', ({ assert }) => {
    const resource = fullResource({ halfDays: [2] })
    const exactCapacity = baseDraft({
      startDate: '2026-06-02',
      endDate: '2026-06-02',
      hoursPerDay: 4,
    })
    const overCapacity = baseDraft({
      startDate: '2026-06-09',
      endDate: '2026-06-09',
      hoursPerDay: 5,
    })

    assert.deepEqual(
      repeatingAllocationAdvisory({
        resource,
        existingLoad: [],
        timeOff: [],
        proposedDrafts: [exactCapacity],
        closures: [],
      }),
      {
        overCapacityAllocations: 0,
        timeOffAllocations: 0,
        nonEffectiveStartAllocations: 0,
      }
    )
    assert.deepEqual(
      repeatingAllocationAdvisory({
        resource,
        existingLoad: [],
        timeOff: [],
        proposedDrafts: [overCapacity],
        closures: [],
      }),
      {
        overCapacityAllocations: 1,
        timeOffAllocations: 0,
        nonEffectiveStartAllocations: 0,
      }
    )
  })
})

test.group('repeatingAllocationAdvisory zero-load and external resources', () => {
  test('keeps zero-load Blocks clean on half days and skips External resources', ({ assert }) => {
    const zeroDraft = baseDraft({ hoursPerDay: 0 })
    assert.deepEqual(
      repeatingAllocationAdvisory({
        resource: fullResource({ halfDays: [1] }),
        existingLoad: [],
        timeOff: [],
        proposedDrafts: [zeroDraft],
        closures: [],
      }),
      {
        overCapacityAllocations: 0,
        timeOffAllocations: 0,
        nonEffectiveStartAllocations: 1,
      }
    )
    assert.deepEqual(
      repeatingAllocationAdvisory({
        resource: fullResource({ kind: 'external' }),
        existingLoad: [],
        timeOff: [],
        proposedDrafts: [zeroDraft],
        closures: [],
      }),
      {
        overCapacityAllocations: 0,
        timeOffAllocations: 0,
        nonEffectiveStartAllocations: 0,
      }
    )
  })

  test('counts monthly starts outside the effective week, including draft 0, but excludes ignored occurrences', ({
    assert,
  }) => {
    const resource = fullResource({ workingDays: [1] })
    const drafts = [
      baseDraft({ startDate: '2026-06-01', endDate: '2026-06-01' }),
      baseDraft({ startDate: '2026-07-01', endDate: '2026-07-06' }),
      baseDraft({ startDate: '2026-08-01', endDate: '2026-08-03' }),
      baseDraft({ startDate: '2026-09-01', endDate: '2026-09-01', ignoreWorkingDays: true }),
    ]

    assert.containsSubset(
      repeatingAllocationAdvisory({
        resource,
        existingLoad: [],
        timeOff: [],
        proposedDrafts: drafts,
        closures: [],
      }),
      {
        nonEffectiveStartAllocations: 2,
      }
    )
  })
})

test.group('repeatingAllocationAdvisory effective starts', () => {
  test('reports zero non-effective starts for a weekly cadence anchored on an effective weekday', ({
    assert,
  }) => {
    const resource = fullResource({ workingDays: [1] })
    const starts = generateRepeatingStartDates('2026-06-01', '2026-06-29', {
      kind: 'weeks',
      interval: 1,
    }).startDates
    const drafts = starts.map((startDate) => baseDraft({ startDate, endDate: startDate }))

    assert.containsSubset(
      repeatingAllocationAdvisory({
        resource,
        existingLoad: [],
        timeOff: [],
        proposedDrafts: drafts,
        closures: [],
      }),
      {
        nonEffectiveStartAllocations: 0,
      }
    )
  })
})
