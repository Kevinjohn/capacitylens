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
})
