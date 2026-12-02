import { test } from '@japa/runner'
import type { AppData } from '@capacitylens/shared/types/entities'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'
import { requireExistingRows } from '#services/planning/writer'

test.group('requireExistingRows', () => {
  const data = {
    allocations: [{ id: 'allocation-hulk' }, { id: 'allocation-thor' }, { id: 'allocation-loki' }],
  } as unknown as AppData

  test('returns the named rows in the order the ids name them', ({ assert }) => {
    const rows = requireExistingRows(data, 'allocations', ['allocation-loki', 'allocation-hulk'])
    assert.deepEqual(
      rows.map((row) => row.id),
      ['allocation-loki', 'allocation-hulk']
    )
    assert.strictEqual(rows[0], data.allocations[2])
  })

  test('refuses the whole list when any id is missing', ({ assert }) => {
    assert.throws(
      () => requireExistingRows(data, 'allocations', ['allocation-hulk', 'allocation-banner']),
      ValidationRefusalException,
      'The record was not found.'
    )
  })

  test('resolves tens of thousands of ids in linear time', ({ assert }) => {
    // A per-id scan of the table is quadratic: about 1.8e9 comparisons here, many seconds.
    const ids = Array.from({ length: 60_000 }, (_, index) => `allocation-${index}`)
    const large = { allocations: ids.map((id) => ({ id })) } as unknown as AppData
    const started = performance.now()
    assert.lengthOf(requireExistingRows(large, 'allocations', ids), ids.length)
    assert.isBelow(performance.now() - started, 1500)
  }).timeout(60_000)
})
