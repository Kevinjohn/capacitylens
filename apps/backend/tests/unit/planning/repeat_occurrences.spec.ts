import { test } from '@japa/runner'
import { buildTimeOffOccurrences } from '#services/planning/repeat_occurrences'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'
import { allocationOccurrences } from '#tests/helpers/unit/planning_fixtures'

test.group('repeat occurrence wrapper', () => {
  test('wraps shared allocation and time-off repeat refusals as ValidationRefusalException', ({
    assert,
  }) => {
    for (const until of ['2026-06-07', '2026-12-02']) {
      assert.throws(
        () => allocationOccurrences('days', { pattern: { kind: 'weeks', interval: 1 }, until }),
        ValidationRefusalException
      )
    }

    const entry = { startDate: '2026-06-30', endDate: '2026-07-01' }
    for (const until of ['2026-06-29', '2027-06-30']) {
      assert.throws(
        () => buildTimeOffOccurrences(entry, { pattern: { kind: 'monthly-last-weekday' }, until }),
        ValidationRefusalException
      )
    }
  })
})
