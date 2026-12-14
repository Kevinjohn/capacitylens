import { test } from '@japa/runner'
import { readApiLimit, readHeavyApiLimit } from '#services/auth/request_limit'

test.group('request limit configuration', () => {
  test('uses the environment-specific API default and rejects invalid configured limits', ({
    assert,
  }) => {
    assert.equal(readApiLimit(undefined, false), 0)
    assert.equal(readApiLimit(undefined, true), 300)
    assert.equal(readApiLimit(1, false), 1)
    assert.equal(readApiLimit(1_000_000, false), 1_000_000)

    for (const invalid of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 1_000_001]) {
      assert.equal(readApiLimit(invalid, false), 0, `configured ${invalid}`)
      assert.equal(readHeavyApiLimit(invalid, false), 0, `heavy configured ${invalid}`)
    }
  })

  test('rounds heavy budgets down and clamps enabled limits between one and twenty', ({
    assert,
  }) => {
    assert.equal(readHeavyApiLimit(undefined, false), 0)
    assert.equal(readHeavyApiLimit(undefined, true), 20)
    const boundaries = [
      [1, 1],
      [14, 1],
      [15, 1],
      [29, 1],
      [30, 2],
      [44, 2],
      [45, 3],
      [299, 19],
      [300, 20],
      [1_000_000, 20],
    ] as const

    for (const [configured, expected] of boundaries) {
      assert.equal(readHeavyApiLimit(configured, false), expected, `configured ${configured}`)
    }
  })
})
