import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { clearIdentities, createUser, signInThroughRoute } from '#tests/helpers/identities'
import {
  createFixtureCompanyForOwner,
  withSessionCookie,
} from '#tests/helpers/authenticated_data_fixture'
import { trusted } from '#tests/helpers/planning/functional_helpers'
import { MembershipFactory } from '#database/factories/membership_factory'
import { ResourceFactory } from '#database/factories/resource_factory'
import { ClientFactory } from '#database/factories/client_factory'

test.group('planning exampleDataAvailable projection', (group) => {
  group.each.setup(async () => {
    await freshDatabase()
    await clearIdentities()
  })

  test('is true for Owner and Admin on an empty company and false for Editor and Viewer', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'bruce@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Bruce Wayne',
    })
    const admin = await createUser({
      email: 'barbara@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Barbara Gordon',
    })
    const editor = await createUser({
      email: 'dick@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Dick Grayson',
    })
    const viewer = await createUser({
      email: 'tim@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Tim Drake',
    })
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises')
    await db.transaction(async (trx) => {
      await MembershipFactory.client(trx)
        .merge({ userId: admin.id, scopeId: companyId, role: 'admin' })
        .create()
      await MembershipFactory.client(trx)
        .merge({ userId: editor.id, scopeId: companyId, role: 'editor' })
        .create()
      await MembershipFactory.client(trx)
        .merge({ userId: viewer.id, scopeId: companyId, role: 'viewer' })
        .create()
    })

    for (const [member, expected] of [
      [owner, true],
      [admin, true],
      [editor, false],
      [viewer, false],
    ] as const) {
      const response = await client.visit('api.planning.show', { companyId }).loginAs(member)
      response.assertStatus(200)
      const body = response.body().data
      assert.equal(body.content, 'full')
      if (body.content !== 'full') throw new Error('Expected a full planning read')
      assert.equal(body.exampleDataAvailable, expected)
    }
  })

  test('is false when the company holds archived or active user records', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'diana@themyscira.example',
      password: 'Amazon-Pass-2026!',
      name: 'Diana Prince',
    })
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Themyscira Studio')

    await db.transaction(async (trx) => {
      await ResourceFactory.client(trx)
        .merge({
          id: 'r-archived-person',
          companyId,
          name: 'Steve Trevor',
          archivedAt: '2026-01-10T00:00:00.000Z',
        })
        .create()
    })

    const withArchivedResource = await client
      .visit('api.planning.show', { companyId })
      .loginAs(owner)
    withArchivedResource.assertStatus(200)
    const archivedResourceBody = withArchivedResource.body().data
    assert.equal(archivedResourceBody.content, 'full')
    if (archivedResourceBody.content !== 'full') throw new Error('Expected a full planning read')
    assert.equal(archivedResourceBody.data.resources.length, 0)
    assert.equal(archivedResourceBody.exampleDataAvailable, false)

    await db.from('resources').where({ id: 'r-archived-person', company_id: companyId }).delete()
    await db.transaction(async (trx) => {
      await ClientFactory.client(trx)
        .merge({
          id: 'c-archived-client',
          companyId,
          name: 'LexCorp',
          builtin: false,
          archivedAt: '2026-01-10T00:00:00.000Z',
        })
        .create()
    })

    const withArchivedClient = await client.visit('api.planning.show', { companyId }).loginAs(owner)
    withArchivedClient.assertStatus(200)
    const archivedClientBody = withArchivedClient.body().data
    assert.equal(archivedClientBody.content, 'full')
    if (archivedClientBody.content !== 'full') throw new Error('Expected a full planning read')
    assert.equal(archivedClientBody.exampleDataAvailable, false)
  })

  test('is false under View as member even on an empty company', async ({ client, assert }) => {
    const owner = await createUser({
      email: 'clark@dailyplanet.example',
      password: 'Krypton-Pass-2026!',
      name: 'Clark Kent',
    })
    const admin = await createUser({
      email: 'lois@dailyplanet.example',
      password: 'Krypton-Pass-2026!',
      name: 'Lois Lane',
    })
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Daily Planet')
    await db.transaction(async (trx) => {
      await MembershipFactory.client(trx)
        .merge({ userId: admin.id, scopeId: companyId, role: 'admin' })
        .create()
    })

    const { cookie } = await signInThroughRoute(client, owner.email, 'Krypton-Pass-2026!')

    const contextResponse = await withSessionCookie(
      client.visit('api.masquerade.show'),
      cookie
    ).send()
    contextResponse.assertStatus(200)
    const initialToken = (contextResponse.body()!.data as { masqueradeToken: string })
      .masqueradeToken

    const started = await withSessionCookie(
      trusted(client.visit('api.masquerade.store', { companyId })),
      cookie
    )
      .header('X-Masquerade-Context', initialToken)
      .json({ targetUserId: admin.id })
      .send()
    started.assertStatus(200)
    const activeToken = (started.body()!.data as { masqueradeToken: string }).masqueradeToken

    const masqueradedRead = await withSessionCookie(
      client.visit('api.planning.show', { companyId }),
      cookie
    )
      .header('X-Masquerade-Context', activeToken)
      .send()
    masqueradedRead.assertStatus(200)
    const body = masqueradedRead.body().data
    assert.equal(body.content, 'full')
    if (body.content !== 'full') throw new Error('Expected a full planning read')
    assert.equal(body.exampleDataAvailable, false)
  })
})
