import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { clearIdentities, createUser } from '#tests/helpers/identities'
import { createFixtureCompanyForOwner, signedInAs } from '#tests/helpers/authenticated_data_fixture'
import { MembershipFactory } from '#database/factories/membership_factory'

test.group('planning getting-started summary and per-user orientation dismissal', (group) => {
  group.each.setup(async () => {
    await freshDatabase()
    await clearIdentities()
  })

  test('includes gettingStarted and orientationDismissed on full planning reads', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'bruce@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Bruce Wayne',
    })
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises')

    const initial = await client.get(`/api/v1/companies/${companyId}/planning`).loginAs(owner)
    initial.assertStatus(200)
    const body = initial.body().data
    assert.equal(body.orientationDismissed, false)
    if (body.content !== 'full' || !body.gettingStarted) {
      throw new Error('Expected a full planning read with gettingStarted')
    }
    assert.equal(body.gettingStarted.dismissed, false)
    assert.isObject(body.gettingStarted.steps)

    const dismissed = await signedInAs(
      client
        .put(`/api/v1/companies/${companyId}/getting-started`)
        .header('sec-fetch-site', 'same-origin')
        .json({ dismissed: true }),
      owner
    ).send()
    dismissed.assertStatus(200)

    const after = await client.get(`/api/v1/companies/${companyId}/planning`).loginAs(owner)
    after.assertStatus(200)
    const afterBody = after.body().data
    if (afterBody.content !== 'full' || !afterBody.gettingStarted) {
      throw new Error('Expected a full planning read with gettingStarted after dismissal')
    }
    assert.equal(afterBody.gettingStarted.dismissed, true)
  })

  test('persists product orientation dismissal per user including Viewers', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'diana@themyscira.example',
      password: 'Amazon-Pass-2026!',
      name: 'Diana Prince',
    })
    const viewer = await createUser({
      email: 'barry@central.example',
      password: 'Flash-Pass-2026!',
      name: 'Barry Allen',
    })
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Justice League')
    await db.transaction(async (trx) => {
      await MembershipFactory.client(trx)
        .merge({ userId: viewer.id, scopeId: companyId, role: 'viewer' })
        .create()
    })

    const dismiss = await signedInAs(
      client
        .put(`/api/v1/companies/${companyId}/orientation`)
        .header('sec-fetch-site', 'same-origin')
        .json({ dismissed: true }),
      viewer
    ).send()
    dismiss.assertStatus(200)
    assert.deepEqual(dismiss.body().data, { dismissed: true })

    const viewerRead = await client.get(`/api/v1/companies/${companyId}/planning`).loginAs(viewer)
    viewerRead.assertStatus(200)
    assert.equal(viewerRead.body().data.orientationDismissed, true)

    const ownerRead = await client.get(`/api/v1/companies/${companyId}/planning`).loginAs(owner)
    ownerRead.assertStatus(200)
    assert.equal(ownerRead.body().data.orientationDismissed, false)
  })
})
