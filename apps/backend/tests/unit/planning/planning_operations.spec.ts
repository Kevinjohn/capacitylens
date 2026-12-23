import { randomUUID } from 'node:crypto'
import { test } from '@japa/runner'
import {
  ALLOCATION_REPEAT_RULES,
  TIME_OFF_REPEAT_RULES,
} from '@capacitylens/shared/lib/repeatingDates'
import { validateMutation } from '#tests/helpers/unit/planning_operations'

const uuid = '782b6098-3560-4d96-a2b6-5c8b271c57b3'
const otherUuid = '86ca2a77-a2e8-4a13-bfa5-7c01f13fd4f5'

test.group('planning operation contracts', () => {
  test('validates allocation creation and strips server-owned and unknown fields', async ({
    assert,
  }) => {
    const input = await validateMutation({
      mutationId: uuid,
      baseRevision: 0,
      intent: {
        operation: 'allocation.create',
        allocation: {
          id: otherUuid,
          resourceId: uuid,
          activityId: otherUuid,
          startDate: '2026-10-19',
          endDate: '2026-10-23',
          hoursPerDay: 7.5,
          status: 'confirmed',
          companyId: uuid,
          createdAt: '2026-10-19T00:00:00.000Z',
          seriesId: uuid,
          clientOnlyField: 'ignored',
        },
      },
    })

    assert.deepEqual(input.intent, {
      operation: 'allocation.create',
      allocation: {
        id: otherUuid,
        resourceId: uuid,
        activityId: otherUuid,
        startDate: '2026-10-19',
        endDate: '2026-10-23',
        hoursPerDay: 7.5,
        status: 'confirmed',
        seriesId: uuid,
      },
    })
  })

  test('rejects malformed UUIDs, revisions, dates and coerced primitives', async ({ assert }) => {
    const valid = {
      mutationId: uuid,
      baseRevision: 0,
      intent: {
        operation: 'allocation.create',
        allocation: {
          id: otherUuid,
          resourceId: uuid,
          activityId: otherUuid,
          startDate: '2026-03-02',
          endDate: '2026-03-06',
          hoursPerDay: 7.5,
          status: 'confirmed',
        },
      },
    } as const

    for (const invalid of [
      { ...valid, baseRevision: -1 },
      { ...valid, baseRevision: '0' },
      { ...valid, mutationId: 'not-a-uuid' },
      {
        ...valid,
        intent: {
          ...valid.intent,
          allocation: { ...valid.intent.allocation, startDate: '2026-02-30' },
        },
      },
      {
        ...valid,
        intent: {
          ...valid.intent,
          allocation: {
            ...valid.intent.allocation,
            startDate: '2026-03-03',
            endDate: '2026-03-02',
          },
        },
      },
      {
        ...valid,
        intent: {
          ...valid.intent,
          allocation: { ...valid.intent.allocation, hoursPerDay: '7.5' },
        },
      },
      {
        ...valid,
        intent: {
          ...valid.intent,
          allocation: { ...valid.intent.allocation, ignoreWorkingDays: 'true' },
        },
      },
    ]) {
      await assert.rejects(() => validateMutation(invalid))
    }
  })

  test('accepts only a canonical timestamp as expectedUpdatedAt and preserves omission vs null', async ({
    assert,
  }) => {
    const edit = {
      mutationId: uuid,
      baseRevision: 0,
      intent: {
        operation: 'catalogue.update',
        entity: { entity: 'clients', id: otherUuid, changes: { name: 'Wayne Enterprises' } },
      },
    } as const

    const accepted = await validateMutation({
      ...edit,
      expectedUpdatedAt: '2026-03-02T09:00:00.000Z',
    })
    assert.equal(accepted.expectedUpdatedAt, '2026-03-02T09:00:00.000Z')
    for (const expectedUpdatedAt of ['yesterday', '2026-03-02T09:00:00Z']) {
      await assert.rejects(() => validateMutation({ ...edit, expectedUpdatedAt }))
    }

    await assert.rejects(() =>
      validateMutation({
        mutationId: uuid,
        baseRevision: 3,
        intent: { operation: 'allocation.update', id: uuid, changes: { unknown: true } },
      })
    )

    const cleared = await validateMutation({
      mutationId: otherUuid,
      baseRevision: 3,
      intent: { operation: 'allocation.update', id: uuid, changes: { note: null } },
    })
    assert.deepEqual(cleared.intent, {
      operation: 'allocation.update',
      id: uuid,
      changes: { note: null },
    })
  })

  test('enforces duplicate id distinctness, delete-group bounds and malformed repeat rejection', async ({
    assert,
  }) => {
    await assert.rejects(() =>
      validateMutation({
        mutationId: otherUuid,
        baseRevision: 5,
        intent: {
          operation: 'allocation.duplicate',
          sourceAllocationId: uuid,
          occurrence: { id: uuid, startDate: '2026-10-26', endDate: '2026-10-30' },
        },
      })
    )

    for (const [operation, limit] of [
      ['allocation.deleteGroup', ALLOCATION_REPEAT_RULES.maxOccurrences],
      ['timeOff.deleteGroup', TIME_OFF_REPEAT_RULES.maxOccurrences],
    ] as const) {
      const body = (count: number) => ({
        mutationId: otherUuid,
        baseRevision: 0,
        intent: { operation, ids: Array.from({ length: count }, () => randomUUID()) },
      })
      const validated = await validateMutation(body(limit))
      assert.equal(validated.intent.operation, operation)
      await assert.rejects(() => validateMutation(body(limit + 1)))
    }

    const dates = { startDate: '2026-10-26', endDate: '2026-10-26' }
    const booking = () => ({
      ...{ id: randomUUID(), resourceId: uuid, activityId: uuid, ...dates },
      ...{ hoursPerDay: 8, status: 'confirmed' },
    })
    const entry = () => ({ id: randomUUID(), resourceId: uuid, type: 'holiday', ...dates })
    for (const [operation, key, limit, build] of [
      ['allocation.restoreGroup', 'allocations', ALLOCATION_REPEAT_RULES.maxOccurrences, booking],
      ['timeOff.restoreGroup', 'timeOff', TIME_OFF_REPEAT_RULES.maxOccurrences, entry],
    ] as const) {
      const send = (rows: object[]) =>
        validateMutation({ mutationId: otherUuid, intent: { operation, [key]: rows } })
      const validated = await send(Array.from({ length: limit }, () => build()))
      assert.equal(validated.intent.operation, operation)
      await assert.rejects(() => send(Array.from({ length: limit + 1 }, () => build())))
      await assert.rejects(() => send([]))
      const repeated = build()
      await assert.rejects(() => send([repeated, repeated]))
      await assert.rejects(() => send([{ ...build(), id: 'al-1' }]))
    }
    await assert.rejects(() =>
      validateMutation({
        mutationId: otherUuid,
        intent: {
          operation: 'allocation.deleteGroup',
          ids: [uuid],
          expectedUpdatedAts: { [uuid]: '2026-10-26' },
        },
      })
    )

    for (const intent of [
      { operation: 'timeOff.repeat', timeOff: null },
      { operation: 'timeOff.deleteGroup', ids: [null] },
    ]) {
      await assert.rejects(() =>
        validateMutation({ mutationId: otherUuid, baseRevision: 0, intent })
      )
    }
  })
})
