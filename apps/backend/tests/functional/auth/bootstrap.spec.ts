import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { clearIdentities, createUser } from '#tests/helpers/identities'
import { createFixtureCompanyForOwner } from '#tests/helpers/authenticated_data_fixture'
import { MembershipFactory } from '#database/factories/membership_factory'
import { UserFactory } from '#database/factories/user_factory'
import { DateTime } from 'luxon'

test.group('GET /api/v1/bootstrap', (group) => {
  group.each.setup(async () => {
    await freshDatabase()
    await clearIdentities()
  })

  test('returns signed-out setup flags and inactive masquerade without a session', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/api/v1/bootstrap')
    response.assertStatus(200)
    const body = response.body().data
    assert.deepEqual(body.masquerade, { active: false, masqueradeToken: null })
    assert.isNotNull(body.session)
    if (!body.session || body.session.authenticated) {
      throw new Error('Expected an unauthenticated bootstrap session')
    }
    assert.equal(body.session.needsSetup, true)
    assert.isNull(body.companies)
  })

  test('returns masquerade token, admitted session and company summaries in one read', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'bruce@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Bruce Wayne',
    })
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises')

    const response = await client.get('/api/v1/bootstrap').loginAs(owner)
    response.assertStatus(200)
    const body = response.body().data

    assert.equal(body.masquerade.active, false)
    assert.isString(body.masquerade.masqueradeToken)
    assert.isAbove((body.masquerade.masqueradeToken ?? '').length, 0)
    if (!body.session || !body.session.authenticated) {
      throw new Error('Expected an authenticated bootstrap session')
    }
    assert.equal(body.session.user.email, 'bruce@wayne.example')
    assert.equal(body.session.companySetupRequired, false)
    if (!body.companies) {
      throw new Error('Expected bootstrap company summaries')
    }
    assert.equal(body.companies.ambiguous, false)
    assert.lengthOf(body.companies.items, 1)
    assert.equal(body.companies.items[0]?.id, companyId)
    assert.equal(body.companies.items[0]?.name, 'Wayne Enterprises')
    assert.equal(body.companies.items[0]?.role, 'owner')
  })

  test('reports ambiguous company directory when more than one company exists', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'clark@dailyplanet.example',
      password: 'Krypton-Pass-2026!',
      name: 'Clark Kent',
    })
    await createFixtureCompanyForOwner(owner.id, 'Daily Planet')
    await createFixtureCompanyForOwner(owner.id, 'Justice League')

    const response = await client.get('/api/v1/bootstrap').loginAs(owner)
    response.assertStatus(200)
    const body = response.body().data

    assert.equal(body.session?.authenticated, true)
    assert.deepEqual(body.companies, { ambiguous: true, items: [] })
  })

  test('returns active masquerade without session or company directory', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'diana@themyscira.example',
      password: 'Amazon-Pass-2026!',
      name: 'Diana Prince',
    })
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Themyscira Studio')
    const member = await db.transaction(async (trx) => {
      const user = await UserFactory.client(trx)
        .merge({
          email: 'selina@gotham.example',
          displayName: 'Selina Kyle',
          emailVerifiedAt: DateTime.now(),
        })
        .create()
      await MembershipFactory.client(trx)
        .merge({ userId: user.id, scopeId: companyId, role: 'viewer' })
        .create()
      return user
    })

    const idle = await client.get('/api/v1/bootstrap').loginAs(owner)
    const idleToken = idle.body().data.masquerade.masqueradeToken as string

    const started = await client
      .post(`/api/v1/companies/${companyId}/masquerade`)
      .loginAs(owner)
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', idleToken)
      .json({ targetUserId: member.id })
    started.assertStatus(200)

    const response = await client.get('/api/v1/bootstrap').loginAs(owner)
    response.assertStatus(200)
    const body = response.body().data

    if (!body.masquerade.active) {
      throw new Error('Expected an active masquerade bootstrap status')
    }
    assert.equal(body.masquerade.companyId, companyId)
    assert.equal(body.masquerade.targetUserId, member.id)
    assert.equal(body.masquerade.actor.email, 'diana@themyscira.example')
    assert.isNull(body.session)
    assert.isNull(body.companies)
  })
})
