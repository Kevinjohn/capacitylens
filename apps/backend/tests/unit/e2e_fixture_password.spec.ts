import { test } from '@japa/runner'
import hash from '@adonisjs/core/services/hash'
import { hashFixturePassword } from '@capacitylens/tooling/fixturePassword'

test.group('E2E fixture password', () => {
  test('the hash the E2E fixtures store verifies with the configured hasher', async ({
    assert,
  }) => {
    const password = '𠀀'.repeat(8) + 'auth-e2e-password-2026'
    const stored = hashFixturePassword(password)
    assert.isTrue(await hash.verify(stored, password))
    assert.isFalse(await hash.verify(stored, 'another-password-2026'))
    // Matching settings: the backend would otherwise rehash it on the first sign-in.
    assert.isFalse(hash.needsReHash(stored))
  })
})
