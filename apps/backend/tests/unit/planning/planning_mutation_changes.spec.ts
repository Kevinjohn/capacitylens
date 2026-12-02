import { test } from '@japa/runner'
import { seed } from '@capacitylens/shared/data/seed'
import {
  changesNothing,
  isRestorationInvalidated,
  listAuditedEntities,
} from '#services/planning/mutation_changes'
import type { WrittenRow } from '#services/planning/writer'
import { catalogueUpdate, writtenRows } from '#tests/helpers/unit/planning_operations'

test.group('planning privacy trigger fields', () => {
  test('restoration ends only when a trigger field actually changes', ({ assert }) => {
    const intent = catalogueUpdate('activities', { kind: 'internal' })
    assert.isTrue(
      isRestorationInvalidated(
        intent,
        writtenRows('activities', { kind: 'project' }, { kind: 'internal' })
      )
    )
    assert.isFalse(
      isRestorationInvalidated(
        intent,
        writtenRows('activities', { kind: 'internal' }, { kind: 'internal' })
      )
    )
    assert.isFalse(
      isRestorationInvalidated(
        catalogueUpdate('clients', { name: 'Wayne' }),
        writtenRows('clients', { name: 'Gotham' }, { name: 'Wayne' })
      )
    )
  })
})

test.group('planning no-change detection', () => {
  const stored = { name: 'Gotham', workingDays: [1, 2], updatedAt: '2026-01-01T00:00:00.000Z' }

  test('rows written with the same values change nothing', ({ assert }) => {
    assert.isTrue(
      changesNothing(writtenRows('clients', stored, { ...stored, workingDays: [1, 2] }))
    )
    assert.isTrue(changesNothing([]))
  })

  test('a row whose only difference is its revision timestamp changes nothing', ({ assert }) => {
    assert.isTrue(
      changesNothing(
        writtenRows('clients', stored, { ...stored, updatedAt: '2026-01-02T00:00:00.000Z' })
      )
    )
  })

  test('a changed field, an insert or a delete is a change', ({ assert }) => {
    assert.isFalse(
      changesNothing(writtenRows('clients', stored, { ...stored, name: 'Metropolis' }))
    )
    assert.isFalse(changesNothing(writtenRows('clients', stored, { ...stored, workingDays: [1] })))
    assert.isFalse(changesNothing(writtenRows('clients', null, stored)))
    assert.isFalse(changesNothing(writtenRows('clients', stored, null)))
  })
})

test.group('planning audited entities', () => {
  /** The seed company with `count` extra copies of its first allocation, each under a fresh id. */
  function withAllocations(count: number) {
    const data = seed()
    const template = data.allocations[0]!
    const extra = Array.from({ length: count }, (_, index) => ({
      ...template,
      id: `bulk-${index}`,
    }))
    return { data: { ...data, allocations: [...data.allocations, ...extra] }, extra }
  }

  test('names a table only for a row visible before or after the write', ({ assert }) => {
    const { data: before, extra } = withAllocations(1)
    const after = { ...before, allocations: before.allocations.filter((row) => row !== extra[0]) }
    const removed: WrittenRow[] = [
      { entity: 'allocations', id: extra[0]!.id, before: extra[0]!, after: null },
    ]
    assert.deepEqual(listAuditedEntities(removed, before, after), ['allocations'])
    const unknown: WrittenRow[] = [{ entity: 'clients', id: 'missing', before: null, after: null }]
    assert.deepEqual(listAuditedEntities(unknown, before, after), [])
  })

  test('a deletion of tens of thousands of rows is listed in linear time', ({ assert }) => {
    // A per-row scan of the table is quadratic: about 1.8e9 comparisons here, many seconds.
    const { data: before, extra } = withAllocations(60_000)
    const after = { ...before, allocations: before.allocations.slice(0, -extra.length) }
    const removed: WrittenRow[] = extra.map((row) => ({
      entity: 'allocations',
      id: row.id,
      before: row,
      after: null,
    }))
    const started = performance.now()
    assert.deepEqual(listAuditedEntities(removed, before, after), ['allocations'])
    assert.isBelow(performance.now() - started, 1500)
  }).timeout(60_000)
})
