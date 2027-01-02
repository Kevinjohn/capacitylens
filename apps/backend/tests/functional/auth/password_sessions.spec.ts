import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import admission from '@kevinjohn/adonisjs-account-admission/services/main'
import User from '#models/user'
import limiter from '@adonisjs/limiter/services/main'
import { resetState } from '#tests/helpers/state_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import {
  withSessionCookie,
  signedInAs,
  createFixtureCompanyForOwner,
} from '#tests/helpers/authenticated_data_fixture'
import {
  clearIdentities,
  signInThroughRoute,
  expectStatus,
  createIdentity,
} from '#tests/helpers/identities'
import { requestBarrier } from '#tests/helpers/request_barrier'
import { masqueradeAdmission } from '#tests/helpers/masquerade_admission'
import type { ApiClient } from '@japa/api-client'
import { firstError } from '#tests/helpers/http_errors'

test.group('password sign-in and sessions', (group) => {
  const email = 'bruce.wayne@wayne.example'
  const password = 'batman-secret-2026'
  const companyId = 'a-studio'

  const companies = (client: ApiClient, cookie: string) =>
    withSessionCookie(client.visit('api.companies.index'), cookie).send()
  const planning = (client: ApiClient, cookie: string) =>
    withSessionCookie(client.visit('api.planning.show', { companyId }), cookie).send()
  const dismiss = (client: ApiClient, cookie: string) =>
    withSessionCookie(client.visit('api.getting_started.update', { companyId }), cookie)
      .timeout({ response: 10000, deadline: 15000 })
      .json({ dismissed: true })
      .send()
  const dismissals = () => db.from('company_getting_started_dismissals')

  async function owner(options: { verified?: boolean; admitted?: boolean } = {}) {
    const userId = await createIdentity(email, { name: 'Bruce Wayne', password, ...options })
    await createFixtureCompanyForOwner(userId, 'Wayne Enterprises', companyId)
    return userId
  }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  test('each sign-in is separate and sign-out ends only its own', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const userId = await owner()
    const wrong = await client
      .visit('api.session.store')
      .header('sec-fetch-site', 'same-origin')
      .json({ email, password: 'not-the-password-2026' })
      .send()
    wrong.assertStatus(401)
    const laptop = await signInThroughRoute(client, email, password)
    const phone = await signInThroughRoute(client, 'Bruce.Wayne@Wayne.example', password)
    assert.equal(phone.userId, userId)
    await dbAssert.assertHas('account_sessions', { user_id: userId }, 2)
    const signedOut = await withSessionCookie(
      client.visit('api.session.destroy'),
      laptop.cookie
    ).send()
    signedOut.assertStatus(200)
    await expectStatus(companies(client, laptop.cookie), 401)
    await expectStatus(companies(client, phone.cookie), 200)
    await dbAssert.assertHas('account_sessions', { user_id: userId }, 1)
  })

  test('a late request cannot recreate its database session after sign-out', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    await owner()
    const { cookie } = await signInThroughRoute(client, email, password)
    // Sign-in creates a database-backed AdonisJS session.
    const session = await db.from('adonis_sessions').select('id').firstOrFail()

    const service = await masqueradeAdmission()
    const original = service.resolve.bind(service)
    const barrier = requestBarrier()
    service.resolve = async (request) => {
      const resolved = await original(request)
      if (request.request.url().endsWith('/getting-started')) {
        request.session.put('lateSessionWrite', 'after-sign-out')
        const commit = request.session.commit.bind(request.session)
        request.session.commit = async () => {
          await barrier.pause()
          await commit()
        }
      }
      return resolved
    }

    const pending = dismiss(client, cookie)
    try {
      // The real handler completes before session middleware attempts its database-store commit.
      await barrier.entered()
      const signedOut = await withSessionCookie(client.visit('api.session.destroy'), cookie).send()
      signedOut.assertStatus(200)
      // Sign-out removes the old framework session before the pending request resumes.
      await dbAssert.assertMissing('adonis_sessions', { id: session.id })

      barrier.release()
      const late = await pending
      assert.equal(
        late.status(),
        200,
        'the request was authorized before sign-out and reaches its response'
      )
      // The late framework-session write does not recreate the destroyed row.
      await dbAssert.assertMissing('adonis_sessions', { id: session.id })
      await expectStatus(companies(client, cookie), 401)
    } finally {
      barrier.release()
      service.resolve = original
      await pending
    }
  })

  test('unconfirmed, unadmitted and disabled identities cannot reach company data', async ({
    client,
    assert,
  }) => {
    const userId = await owner({ verified: false })
    const unconfirmed = await signInThroughRoute(client, email, password)
    const user = await User.findOrFail(userId)
    const me = await signedInAs(client.visit('api.session.show'), user).send()
    me.assertStatus(200)
    assert.isFalse(me.body().data.emailVerified)
    await expectStatus(planning(client, unconfirmed.cookie), 403)
    await expectStatus(dismiss(client, unconfirmed.cookie), 403)

    await db.from('users').where('id', userId).update({
      email_verified_at: new Date().toISOString(),
      unverified_email: null,
    })
    await expectStatus(planning(client, unconfirmed.cookie), 200)

    await admission.operator.revoke({ email })
    await expectStatus(planning(client, unconfirmed.cookie), 403)
    const limited = await signedInAs(client.visit('api.session.show'), user).send()
    assert.isFalse(limited.body().data.admission.admitted)

    await admission.operator.approve({ email })
    await db.from('memberships').where('user_id', userId).update({ status: 'suspended' })
    await expectStatus(planning(client, unconfirmed.cookie), 403)
    assert.lengthOf(await dismissals(), 0)
  })

  test('a password change ends every sign-in and retires the old password', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const userId = await owner()
    await createFixtureCompanyForOwner(userId, 'Stark Industries', 'a-loft')
    const laptop = await signInThroughRoute(client, email, password)
    const phone = await signInThroughRoute(client, email, password)
    const wrong = await withSessionCookie(client.visit('api.password.update'), laptop.cookie)
      .json({ currentPassword: 'not-the-password-2026', newPassword: 'another-batman-2026' })
      .send()
    wrong.assertStatus(403)
    assert.equal(firstError(wrong).code, 'E_CURRENT_PASSWORD_INCORRECT')
    await expectStatus(companies(client, phone.cookie), 200)
    const tooShort = await withSessionCookie(client.visit('api.password.update'), laptop.cookie)
      .json({ currentPassword: password, newPassword: 'Q7v!m2Z' })
      .send()
    tooShort.assertStatus(422)
    await expectStatus(companies(client, phone.cookie), 200)
    const changed = await withSessionCookie(client.visit('api.password.update'), laptop.cookie)
      .json({ currentPassword: password, newPassword: 'Q7v!m2Za' })
      .send()
    changed.assertStatus(200)
    assert.deepEqual(changed.body().data, { ok: true, signedOut: true })
    await expectStatus(companies(client, laptop.cookie), 401)
    await expectStatus(companies(client, phone.cookie), 401)
    await dbAssert.assertMissing('account_sessions', { user_id: userId })
    const old = await client
      .visit('api.session.store')
      .header('sec-fetch-site', 'same-origin')
      .json({ email, password })
      .send()
    old.assertStatus(401)
    await signInThroughRoute(client, email, 'Q7v!m2Za')
    const stored = await db.from('users').where('id', userId).select('password').first()
    assert.match(String(stored?.password), /^\$(scrypt|argon2|bcrypt)/)
    await dbAssert.assertHas(
      'audit_events',
      { scope_id: companyId, action: 'identity.credentials_changed', actor_id: userId },
      1
    )
    await dbAssert.assertHas(
      'audit_events',
      { scope_id: 'a-loft', action: 'identity.credentials_changed', actor_id: userId },
      1
    )
    await dbAssert.assertHas('audit_events', { action: 'identity.credentials_changed' }, 2)
  })

  test('a new password is screened offline for common, email and product terms', async ({
    client,
    assert,
  }) => {
    await owner()
    const { cookie } = await signInThroughRoute(client, email, password)
    const change = (newPassword: string) =>
      withSessionCookie(client.visit('api.password.update'), cookie)
        .json({ currentPassword: password, newPassword })
        .send()
    for (const [newPassword, code] of [
      ['password', 'E_ACCOUNT_KIT_COMMON_PASSWORD'],
      ['1qaz2wsx3edc4rfv', 'E_ACCOUNT_KIT_COMMON_PASSWORD'],
      // Account Kit's offline list includes 13,000 entries of at least 8 code points.
      ['thisismypassword', 'E_ACCOUNT_KIT_COMMON_PASSWORD'],
      ['qazwsxedcrfvtgbyhn', 'E_ACCOUNT_KIT_COMMON_PASSWORD'],
      ['Bruce.Wayne@Wayne.example!', 'E_ACCOUNT_KIT_CONTEXT_PASSWORD'],
      ['bruce.wayne-gotham-2026', 'E_ACCOUNT_KIT_CONTEXT_PASSWORD'],
      ['my-CapacityLens-2026', 'E_ACCOUNT_KIT_CONTEXT_PASSWORD'],
      ['my capacity lens 2026', 'E_ACCOUNT_KIT_CONTEXT_PASSWORD'],
    ] as const) {
      const refused = await change(newPassword)
      refused.assertStatus(422)
      assert.equal(firstError(refused).code, code, newPassword)
    }
    // Every refusal left the session and the old password in place.
    await expectStatus(companies(client, cookie), 200)
    const changed = await change('gotham-night-watch-2026')
    changed.assertStatus(200)
  })

  test('a new sign-in is registered to expire after 14 idle days', async ({ client, assert }) => {
    const userId = await owner()
    const before = Date.now()
    const response = await client
      .visit('api.session.store')
      .header('sec-fetch-site', 'same-origin')
      .json({ email, password })
      .send()
    response.assertStatus(200)
    const session = await db.from('account_sessions').where('user_id', userId).firstOrFail()
    const idleDays = (new Date(session.expires_at).getTime() - before) / 86_400_000
    assert.closeTo(idleDays, 14, 0.01)
    // The browser keeps the cookie exactly as long as the registry keeps the sign-in.
    assert.equal(response.cookie('adonis-session')?.maxAge, 14 * 86_400)
  })

  test('a sign-in ends 90 days after it began, however recently it was used', async ({
    client,
    assert,
  }) => {
    const userId = await owner()
    const { cookie } = await signInThroughRoute(client, email, password)
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
    const sessions = () => db.from('account_sessions').where('user_id', userId)
    // Used five minutes ago, so its idle deadline is far off; only its age stands in the way.
    await sessions().update({ created_at: daysAgo(89), last_seen_at: daysAgo(0.004) })
    await expectStatus(companies(client, cookie), 200)
    // A touch never extends the idle deadline past the absolute one.
    await sessions().update({ last_seen_at: daysAgo(1) })
    await expectStatus(companies(client, cookie), 200)
    const touched = await sessions().firstOrFail()
    const deadlineDays = (new Date(touched.expires_at).getTime() - Date.now()) / 86_400_000
    assert.closeTo(deadlineDays, 1, 0.01)
    await sessions().update({ created_at: daysAgo(91) })
    await expectStatus(companies(client, cookie), 401)
  })

  test('an expired or unregistered sign-in is refused', async ({ client }) => {
    const userId = await owner()
    const expiring = await signInThroughRoute(client, email, password)
    await db
      .from('account_sessions')
      .where('user_id', userId)
      .update({ expires_at: '2000-01-01T00:00:00.000Z' })
    await expectStatus(companies(client, expiring.cookie), 401)
    const removed = await signInThroughRoute(client, email, password)
    await db.from('account_sessions').where('user_id', userId).delete()
    await expectStatus(companies(client, removed.cookie), 401)
  })

  test('signing out with an idle-expired session removes its registry row', async ({
    client,
    db: dbAssert,
  }) => {
    const userId = await owner()
    const { cookie } = await signInThroughRoute(client, email, password)
    await db
      .from('account_sessions')
      .where('user_id', userId)
      .update({ expires_at: '2000-01-01T00:00:00.000Z' })
    const signedOut = await withSessionCookie(client.visit('api.session.destroy'), cookie).send()
    signedOut.assertStatus(200)
    signedOut.assertBody({ data: { ok: true } })
    await dbAssert.assertMissing('account_sessions', { user_id: userId })
  })

  test('a session revoked after request admission refuses the protected write', async ({
    client,
    assert,
  }) => {
    const userId = await owner()
    const { cookie } = await signInThroughRoute(client, email, password)
    const service = await masqueradeAdmission()
    const original = service.resolve.bind(service)
    const barrier = requestBarrier()
    service.resolve = async (request) => {
      const resolved = await original(request)
      if (request.request.url().endsWith('/getting-started')) await barrier.pause()
      return resolved
    }
    const audits = await db.from('audit_events')
    const revisions = await db.from('company_planning_revisions')
    const pending = dismiss(client, cookie)
    try {
      await barrier.entered()
      await db.from('account_sessions').where('user_id', userId).delete()
      barrier.release()
      const refused = await pending
      refused.assertStatus(401)
      assert.lengthOf(await dismissals(), 0)
      assert.deepEqual(await db.from('audit_events'), audits)
      assert.deepEqual(await db.from('company_planning_revisions'), revisions)
    } finally {
      barrier.release()
      service.resolve = original
      await pending
    }
  })

  test('a write that commits before a revocation stands, and the next one is refused', async ({
    client,
    assert,
  }) => {
    const userId = await owner()
    const { cookie } = await signInThroughRoute(client, email, password)
    const [written, revoked] = await Promise.all([
      dismiss(client, cookie),
      db.from('account_sessions').where('user_id', userId).delete(),
    ])
    if (written.status() === 200) assert.lengthOf(await dismissals(), 1)
    else {
      written.assertStatus(401)
      assert.lengthOf(await dismissals(), 0)
    }
    assert.equal(Number(revoked), 1)
    await expectStatus(dismiss(client, cookie), 401)
  })
})
