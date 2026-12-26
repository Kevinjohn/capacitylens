import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { freshDatabase } from '#tests/helpers/fresh_database'
import {
  clearIdentities,
  createIdentity,
  createUser,
  sessionCookieHeader,
  signInThroughRoute,
} from '#tests/helpers/identities'
import { firstError } from '#tests/helpers/http_errors'
import User from '#models/user'
import { createFixtureCompanyForOwner } from '#tests/helpers/authenticated_data_fixture'
import { MembershipFactory } from '#database/factories/membership_factory'
import { UserFactory } from '#database/factories/user_factory'
import { DateTime } from 'luxon'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import type { Assert } from '@japa/assert'

/** The bootstrap `session` of either shape, read loosely for gate and flag assertions. */
interface LooseSession {
  authenticated: boolean
  emailVerified?: boolean
  admission?: { admitted: boolean }
  companySetupRequired?: boolean
  membershipRequired?: boolean
  passwordResetEmail?: boolean
  needsSetup?: boolean
  allowOpenSignUp?: boolean
  defaultLanguage?: string
}

test.group('GET /api/v1/bootstrap', (group) => {
  function sessionOf(response: ApiResponse): LooseSession {
    const session = response.body().data.session as LooseSession | null
    if (!session) throw new Error('Expected a bootstrap session')
    return session
  }

  group.each.setup(async () => {
    await freshDatabase()
    await clearIdentities()
  })

  test('returns signed-out setup flags and inactive masquerade without a session', async ({
    client,
    assert,
  }) => {
    const response = await client.visit('api.bootstrap.show')
    response.assertStatus(200)
    const body = response.body().data
    assert.deepEqual(body.masquerade, { active: false, masqueradeToken: null })
    assert.isNotNull(body.session)
    if (!body.session || body.session.authenticated) {
      throw new Error('Expected an unauthenticated bootstrap session')
    }
    assert.equal(body.session.needsSetup, true)
    assert.equal(body.session.defaultLanguage, 'en')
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

    const response = await client.visit('api.bootstrap.show').loginAs(owner)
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
    assert.equal(body.session.defaultLanguage, 'en')
    if (!body.companies) {
      throw new Error('Expected bootstrap company summaries')
    }
    assert.equal(body.companies.ambiguous, false)
    assert.lengthOf(body.companies.items, 1)
    assert.equal(body.companies.items[0]?.id, companyId)
    assert.equal(body.companies.items[0]?.name, 'Wayne Enterprises')
    assert.equal(body.companies.items[0]?.role, 'owner')
  })

  test('omits the company directory when includeCompanies=0 and validates the flag', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'bruce@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Bruce Wayne',
    })
    const companyId = await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises')

    const omitted = await client
      .visit('api.bootstrap.show')
      .qs({ includeCompanies: '0' })
      .loginAs(owner)
    omitted.assertStatus(200)
    const omittedBody = omitted.body().data
    assert.equal(omittedBody.masquerade.active, false)
    assert.equal(omittedBody.session?.authenticated, true)
    assert.isNull(omittedBody.companies)

    const included = await client
      .visit('api.bootstrap.show')
      .qs({ includeCompanies: '1' })
      .loginAs(owner)
    included.assertStatus(200)
    assert.equal(included.body().data.companies?.ambiguous, false)
    assert.equal(included.body().data.companies?.items[0]?.id, companyId)

    const invalid = await client
      .visit('api.bootstrap.show')
      .unsafeQs('includeCompanies=2')
      .loginAs(owner)
    invalid.assertStatus(422)
    assert.equal(
      (invalid.body() as unknown as { errors: Array<{ field: string }> }).errors[0]?.field,
      'includeCompanies'
    )
  })

  test('returns all active companies in alphabetical order when more than one company exists', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'clark@dailyplanet.example',
      password: 'Krypton-Pass-2026!',
      name: 'Clark Kent',
    })
    const dailyPlanetId = await createFixtureCompanyForOwner(owner.id, 'Daily Planet')
    const justiceLeagueId = await createFixtureCompanyForOwner(owner.id, 'Justice League')

    const response = await client.visit('api.bootstrap.show').loginAs(owner)
    response.assertStatus(200)
    const body = response.body().data

    assert.equal(body.session?.authenticated, true)
    assert.equal(body.companies?.ambiguous, false)
    assert.deepEqual(
      body.companies?.items.map((entry) => ({
        id: entry.id,
        name: entry.name,
        role: entry.role,
      })),
      [
        { id: dailyPlanetId, name: 'Daily Planet', role: 'owner' },
        { id: justiceLeagueId, name: 'Justice League', role: 'owner' },
      ]
    )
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

    const idle = await client.visit('api.bootstrap.show').loginAs(owner)
    const idleToken = idle.body().data.masquerade.masqueradeToken as string

    const started = await client
      .visit('api.masquerade.store', { companyId })
      .loginAs(owner)
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', idleToken)
      .json({ targetUserId: member.id })
    started.assertStatus(200)

    const response = await client.visit('api.bootstrap.show').loginAs(owner)
    response.assertStatus(200)
    const body = response.body().data

    if (!body.masquerade.active) {
      throw new Error('Expected an active masquerade bootstrap status')
    }
    assert.equal(body.masquerade.companyId, companyId)
    assert.equal(body.masquerade.companyName, 'Themyscira Studio')
    assert.equal(body.masquerade.targetUserId, member.id)
    assert.equal(body.masquerade.actor.email, 'diana@themyscira.example')
    assert.isNull(body.session)
    assert.isNull(body.companies)
  })

  test('reports an active masquerade in the company the page names', async ({ client, assert }) => {
    const owner = await createUser({
      email: 'diana@themyscira.example',
      password: 'Amazon-Pass-2026!',
      name: 'Diana Prince',
    })
    const companyIds = [
      await createFixtureCompanyForOwner(owner.id, 'Themyscira Studio', 'a-studio'),
      await createFixtureCompanyForOwner(owner.id, 'Daily Planet', 'b-studio'),
    ]
    const member = await db.transaction(async (trx) => {
      const user = await UserFactory.client(trx)
        .merge({
          email: 'selina@gotham.example',
          displayName: 'Selina Kyle',
          emailVerifiedAt: DateTime.now(),
        })
        .create()
      for (const scopeId of companyIds) {
        await MembershipFactory.client(trx)
          .merge({ userId: user.id, scopeId, role: 'viewer' })
          .create()
      }
      return user
    })

    const idle = await client.visit('api.bootstrap.show').loginAs(owner)
    const started = await client
      .visit('api.masquerade.store', { companyId: companyIds[1] })
      .loginAs(owner)
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', idle.body().data.masquerade.masqueradeToken as string)
      .json({ targetUserId: member.id })
    started.assertStatus(200)

    // Either company holds the mode; each named company must be the one reported.
    const expectedNames = ['Themyscira Studio', 'Daily Planet']
    for (const [index, companyId] of companyIds.entries()) {
      const response = await client.visit('api.bootstrap.show').qs({ companyId }).loginAs(owner)
      response.assertStatus(200)
      const body = response.body().data
      if (!body.masquerade.active) throw new Error('Expected an active masquerade bootstrap status')
      assert.equal(body.masquerade.companyId, companyId)
      assert.equal(body.masquerade.companyName, expectedNames[index])
    }
  })
  /** Signed in, with the company directory unreadable: the gate named by `gate` is closed. */
  async function assertGateClosed(
    client: ApiClient,
    assert: Assert,
    user: User,
    gate: 'emailVerified' | 'admission' | 'membershipRequired' | 'companySetupRequired'
  ) {
    const response = await client.visit('api.bootstrap.show').loginAs(user)
    response.assertStatus(200)
    const body = response.body().data
    const session = sessionOf(response)
    assert.isTrue(session.authenticated)
    assert.isNull(body.companies)
    assert.isFalse(body.masquerade.active)
    if (gate === 'emailVerified') assert.isFalse(session.emailVerified)
    else if (gate === 'admission') assert.isFalse(session.admission?.admitted)
    else assert.isTrue(session[gate])
  }

  test('an unconfirmed address is signed in with no company directory', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'bruce@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Bruce Wayne',
    })
    await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises')
    const person = await User.findOrFail(
      await createIdentity('barbara@gotham.example', { name: 'Barbara Gordon', verified: false })
    )
    await assertGateClosed(client, assert, person, 'emailVerified')
  })

  test('a pending admission is signed in with no company directory', async ({ client, assert }) => {
    const owner = await createUser({
      email: 'bruce@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Bruce Wayne',
    })
    await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises')
    const person = await User.findOrFail(
      await createIdentity('dick@gotham.example', { name: 'Dick Grayson', admitted: false })
    )
    await assertGateClosed(client, assert, person, 'admission')
  })

  test('an admitted person without a membership is signed in with no company directory', async ({
    client,
    assert,
  }) => {
    const owner = await createUser({
      email: 'bruce@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Bruce Wayne',
    })
    await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises')
    const person = await User.findOrFail(
      await createIdentity('alfred@wayne.example', { name: 'Alfred Pennyworth' })
    )
    await assertGateClosed(client, assert, person, 'membershipRequired')
  })

  test('an admitted sole identity awaiting its first company has no company directory', async ({
    client,
    assert,
  }) => {
    const person = await User.findOrFail(
      await createIdentity('tony@stark.example', { name: 'Tony Stark' })
    )
    await assertGateClosed(client, assert, person, 'companySetupRequired')
  })

  test('a revoked session reads as signed out, not as a 401', async ({ client, assert }) => {
    const owner = await createUser({
      email: 'bruce@wayne.example',
      password: 'Wayne-Pass-2026!',
      name: 'Bruce Wayne',
    })
    await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises')
    const { cookie } = await signInThroughRoute(client, 'bruce@wayne.example', 'Wayne-Pass-2026!')
    const signedIn = await client
      .visit('api.bootstrap.show')
      .header('cookie', sessionCookieHeader(cookie))
    assert.isTrue(sessionOf(signedIn).authenticated)

    await db.from('account_sessions').where('user_id', owner.id).delete()

    const response = await client
      .visit('api.bootstrap.show')
      .header('cookie', sessionCookieHeader(cookie))
    response.assertStatus(200)
    const body = response.body().data
    assert.deepEqual(body.masquerade, { active: false, masqueradeToken: null })
    assert.isFalse(sessionOf(response).authenticated)
    assert.isNull(body.companies)
  })

  test('signed-out flags match the 401 body of the session read', async ({ client, assert }) => {
    const flagsOf = async () => {
      const me = await client.visit('api.session.show')
      me.assertStatus(401)
      const entry = firstError(me)
      const boot = await client.visit('api.bootstrap.show')
      boot.assertStatus(200)
      const session = sessionOf(boot)
      assert.isFalse(session.authenticated)
      assert.deepEqual(
        {
          passwordResetEmail: session.passwordResetEmail,
          needsSetup: session.needsSetup,
          allowOpenSignUp: session.allowOpenSignUp ?? false,
          defaultLanguage: session.defaultLanguage,
        },
        {
          passwordResetEmail: entry.passwordResetEmail,
          needsSetup: entry.needsSetup ?? false,
          allowOpenSignUp: entry.allowOpenSignUp ?? false,
          defaultLanguage: entry.defaultLanguage,
        }
      )
      return session.needsSetup === true
    }

    assert.isTrue(await flagsOf())
    await createIdentity('clark@dailyplanet.example', { name: 'Clark Kent' })
    assert.isFalse(await flagsOf())
  })
})
