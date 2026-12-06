import { test } from '@japa/runner'
import type { ApiClient, ApiResponse } from '@japa/api-client'
import app from '@adonisjs/core/services/app'
import type accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { fakeAccountKit } from '@kevinjohn/adonisjs-account-kit/testing'
import { E_ACCOUNT_KIT_POST_COMMIT } from '@kevinjohn/adonisjs-account-kit/errors'
import type { AccountUser } from '@kevinjohn/adonisjs-account-kit/types'
import limiter from '@adonisjs/limiter/services/main'
import db from '@adonisjs/lucid/services/db'
import SignUpClosedException from '#exceptions/sign_up_closed_exception'
import { AccountRequestService } from '#services/account_kit/account_request_service'
import env from '#start/env'
import { resetState } from '#tests/helpers/state_fixture'
import { firstError } from '#tests/helpers/http_errors'
import { freshDatabase } from '#tests/helpers/fresh_database'
import {
  createFixtureCompanyForOwner,
  withSessionCookie,
} from '#tests/helpers/authenticated_data_fixture'
import { captureMail, clearIdentities, createIdentity } from '#tests/helpers/identities'

const owner = { email: 'bruce.wayne@wayne.example', name: 'Bruce Wayne' }
const visitor = { email: 'clark.kent@wayne.example', name: 'Clark Kent' }

test.group('email-first open sign-up', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  /** Opens sign-up for one test and restores the configured value afterwards. */
  function openSignUp(cleanup: (fn: () => void) => void, enabled = true) {
    const prior = env.get('CAPACITYLENS_ALLOW_OPEN_SIGN_UP')
    env.set('CAPACITYLENS_ALLOW_OPEN_SIGN_UP', enabled)
    cleanup(() => env.set('CAPACITYLENS_ALLOW_OPEN_SIGN_UP', prior))
  }

  async function company() {
    const ownerId = await createIdentity(owner.email, { name: owner.name })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', 'a-studio')
  }

  const signedOutStatus = async (client: ApiClient) => {
    const response = await client.visit('api.session.show').send()
    response.assertStatus(401)
    return firstError(response) as unknown as Record<string, unknown>
  }

  test('the sign-in answer offers sign-up only when it can complete', async ({
    client,
    assert,
    cleanup,
  }) => {
    openSignUp(cleanup)
    cleanup(captureMail()[Symbol.dispose])
    // No identity yet: setup comes first.
    assert.notProperty(await signedOutStatus(client), 'allowOpenSignUp')
    const ownerId = await createIdentity(owner.email, { name: owner.name })
    // An identity but no company: sign-up is refused until the company exists.
    assert.notProperty(await signedOutStatus(client), 'allowOpenSignUp')
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', 'a-studio')
    assert.propertyVal(await signedOutStatus(client), 'allowOpenSignUp', true)
    openSignUp(cleanup, false)
    assert.notProperty(await signedOutStatus(client), 'allowOpenSignUp')
  })

  test('the sign-in answer omits sign-up while mail is not configured', async ({
    client,
    assert,
    cleanup,
  }) => {
    openSignUp(cleanup)
    await company()
    const prior = env.get('CAPACITYLENS_MAIL_HOST')
    env.set('CAPACITYLENS_MAIL_HOST', '')
    cleanup(() => env.set('CAPACITYLENS_MAIL_HOST', prior ?? ''))
    assert.notProperty(await signedOutStatus(client), 'allowOpenSignUp')
  })

  /**
   * Records each registration. The kit's registration availability is fixed when the application
   * boots, where open sign-up is off, so the route's call into it is observed rather than run. The
   * product's admission callback still runs, in a transaction as the kit runs it.
   */
  async function recordRegistrations(cleanup: (fn: () => void) => void, failure?: Error) {
    const calls: Array<Parameters<typeof accountKit.registration.register>[0]> = []
    const register: typeof accountKit.registration.register = async (input, admit) => {
      calls.push(input)
      if (typeof admit !== 'function') throw new Error('Open sign-up needs an admission callback')
      await db.transaction((trx) => admit({ email: input.email }, trx))
      if (failure) throw failure
      return {
        id: `registered-${calls.length}`,
        email: input.email,
        unverifiedEmail: input.email,
        hasPassword: true,
        emailVerifiedAt: null,
      } satisfies AccountUser
    }
    const fake = await fakeAccountKit(app, { registration: { register } })
    cleanup(() => fake.restore())
    return calls
  }

  /** The session the sign-up answer carries is still signed out. */
  async function expectSignedOut(client: ApiClient, response: ApiResponse) {
    const cookie = response.cookie('adonis-session')?.value as string | undefined
    const me = cookie
      ? await withSessionCookie(client.visit('api.session.show'), cookie).send()
      : await client.visit('api.session.show').send()
    me.assertStatus(401)
  }

  const signUp = (client: ApiClient, body: { email: string; name: string }) =>
    client.visit('api.new_account.store').header('sec-fetch-site', 'same-origin').json(body).send()

  test('sign-up takes an address and a name, registers with a discarded random password and signs nobody in', async ({
    client,
    assert,
    cleanup,
  }) => {
    await company()
    openSignUp(cleanup)
    cleanup(captureMail()[Symbol.dispose])
    const calls = await recordRegistrations(cleanup)
    const first = await signUp(client, visitor)
    const second = await signUp(client, { email: 'diana.prince@wayne.example', name: 'Diana' })
    for (const response of [first, second]) {
      response.assertStatus(202)
      assert.deepEqual(response.body(), { data: { verificationSent: true } })
      await expectSignedOut(client, response)
    }
    assert.deepInclude(calls[0], { email: visitor.email, registrationData: { name: visitor.name } })
    // 32 random bytes, never sent back and different every time.
    for (const call of calls) assert.match(call.password ?? '', /^[A-Za-z0-9_-]{43}$/)
    assert.notEqual(calls[0].password, calls[1].password)
    assert.notInclude(JSON.stringify([first.body(), second.body()]), String(calls[0].password))
  })

  test('sign-up canonicalizes display-name whitespace and rejects disallowed characters', async ({
    client,
    assert,
    cleanup,
  }) => {
    await company()
    openSignUp(cleanup)
    cleanup(captureMail()[Symbol.dispose])
    const calls = await recordRegistrations(cleanup)

    const rejected = await signUp(client, { email: visitor.email, name: 'Clark 🚀' })
    rejected.assertStatus(422)
    assert.lengthOf(calls, 0)

    const accepted = await signUp(client, {
      email: visitor.email,
      name: '  Clark   Kent  ',
    })
    accepted.assertStatus(202)
    assert.deepInclude(calls[0], { email: visitor.email, registrationData: { name: 'Clark Kent' } })
  })

  test('a sign-up whose confirmation email failed reports it without creating a session', async ({
    client,
    assert,
    cleanup,
  }) => {
    await company()
    openSignUp(cleanup)
    cleanup(captureMail()[Symbol.dispose])
    await recordRegistrations(cleanup, new E_ACCOUNT_KIT_POST_COMMIT('A follow-up failed.'))
    const response = await signUp(client, visitor)
    response.assertStatus(202)
    assert.deepEqual(response.body(), { data: { verificationSent: false } })
    await expectSignedOut(client, response)
  })

  test('registration admits a sign-up only once the first company exists', async ({
    assert,
    cleanup,
  }) => {
    // The route checks first; the admission closes the race inside the registration transaction.
    const calls = await recordRegistrations(cleanup)
    const accountRequests = await app.container.make(AccountRequestService)
    const register = () =>
      accountRequests.registerAccount({ email: visitor.email, password: 'unused-placeholder' })
    await assert.rejects(register, SignUpClosedException)
    await company()
    await register()
    assert.lengthOf(calls, 2)
  })
})
