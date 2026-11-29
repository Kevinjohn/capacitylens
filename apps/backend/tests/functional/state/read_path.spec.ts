import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { replaceWithSeed } from '#tests/helpers/state_fixture'
import { resetAuthenticatedClient } from '#tests/helpers/authenticated_data_fixture'

test.group('read path', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(() => replaceWithSeed())

  test('refuses anonymous state, then reports a real signed-in identity', async ({
    client,
    assert,
  }) => {
    const state = await client.visit('api.company_state.show')
    state.assertStatus(401)
    client = await resetAuthenticatedClient(client, true)
    const identity = await client.visit('api.session.show')
    identity.assertStatus(200)
    assert.equal(identity.body().data.user.email, 'bruce.wayne@wayne.example')
  })

  test('exposes liveness and readiness', async ({ client, assert }) => {
    const live = await client.visit('health_checks.live')
    const ready = await client.visit('health_checks.ready')
    assert.deepEqual(live.body(), { ok: true })
    assert.isTrue(ready.body().isHealthy)
    assert.equal(ready.body().status, 'ok')
    assert.lengthOf(ready.body().checks, 1)
    assert.equal(ready.body().checks[0].name, 'Database health check (sqlite)')
  })
})
