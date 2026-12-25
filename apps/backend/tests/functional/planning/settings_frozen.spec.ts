import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { readState } from '#tests/helpers/state_fixture'
import {
  companyId,
  configureAuth,
  resetPlanningFixture,
  loginAsMember,
} from '#tests/helpers/planning/functional_helpers'
import { mutate } from '#tests/helpers/planning/mutations'
import { signedInAs } from '#tests/helpers/authenticated_data_fixture'

test.group('typed company calendar settings', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetPlanningFixture()
  })

  test('initialises each frozen field once and refuses later changes without advancing revision', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    let revision = 0
    for (const [field, initial, replacement] of [
      ['weekStartsOn', 0, 1],
      ['timezone', 'Europe/London', 'UTC'],
    ] as const) {
      const first = await mutate(client, cookie, {
        operation: 'settings.update',
        changes: { [field]: initial },
      })
      first.assertStatus(200)
      revision += 1
      const before = await readState(companyId, true)
      const refused = await mutate(client, cookie, {
        operation: 'settings.update',
        changes: { [field]: replacement },
      })
      refused.assertStatus(409)
      assert.deepEqual(await readState(companyId, true), before)
      const planning = await signedInAs(
        client.visit('api.planning.show', { companyId }),
        cookie
      ).send()
      planning.assertStatus(200)
      assert.equal(planning.body().data.revision, revision)
    }
  })

  test('allows updating company language to a shipped locale and rejects unsupported values', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()

    const updated = await mutate(client, cookie, {
      operation: 'settings.update',
      changes: { language: 'en' },
    })
    updated.assertStatus(200)
    const state = await readState(companyId, true)
    assert.equal(state.companies[0]?.language, 'en')

    const refused = await mutate(client, cookie, {
      operation: 'settings.update',
      changes: { language: 'xx-unsupported' },
    })
    refused.assertStatus(422)
    assert.deepEqual(await readState(companyId, true), state)
  })
})
