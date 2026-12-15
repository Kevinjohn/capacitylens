import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { replaceWithSeed } from '#tests/helpers/state_fixture'
import { seedDataOwner, signedInAs } from '#tests/helpers/authenticated_data_fixture'

test.group('read path', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(() => replaceWithSeed())

  test('refuses anonymous planning reads, then reports a real signed-in identity', async ({
    client,
    assert,
  }) => {
    const planning = await client.visit('api.planning.show', { companyId: 'a-studio' })
    planning.assertStatus(401)
    const owner = await seedDataOwner(true)
    const identity = await signedInAs(client.visit('api.session.show'), owner)
    identity.assertStatus(200)
    assert.equal(identity.body().data.user.email, 'bruce.wayne@wayne.example')
  })

  test('exposes liveness and readiness', async ({ client, assert }) => {
    const live = await client.visit('health.live')
    const ready = await client.visit('health.ready')
    assert.deepEqual(live.body(), { ok: true })
    assert.isTrue(ready.body().isHealthy)
    assert.equal(ready.body().status, 'ok')
    assert.lengthOf(ready.body().checks, 1)
    assert.equal(ready.body().checks[0].name, 'Database health check (sqlite)')
  })
})
