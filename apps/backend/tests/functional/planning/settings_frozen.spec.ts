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

  test('refuses changing company language through ordinary settings mutations', async ({
    client,
    assert,
    cleanup,
  }) => {
    configureAuth(cleanup)
    const { cookie } = await loginAsMember()
    const before = await readState(companyId, true)

    for (const language of ['en', 'xx-unsupported']) {
      const refused = await mutate(client, cookie, {
        operation: 'settings.update',
        changes: { language },
      })
      refused.assertStatus(422)
    }
    assert.deepEqual(await readState(companyId, true), before)
  })
})
