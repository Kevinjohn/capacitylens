import { test } from '@japa/runner'
import emitter from '@adonisjs/core/services/emitter'
import mail from '@adonisjs/mail/services/main'
import limiter from '@adonisjs/limiter/services/main'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import env from '#start/env'
import { firstError } from '#tests/helpers/http_errors'
import { resetState } from '#tests/helpers/state_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import {
  clearIdentities,
  createIdentity,
  linkToken,
  signInThroughRoute,
} from '#tests/helpers/identities'
import {
  createFixtureCompanyForOwner,
  withSessionCookie,
} from '#tests/helpers/authenticated_data_fixture'

test.group('unconfigured mail', (group) => {
  const password = 'batman-secret-2026'
  const owner = { email: 'bruce.wayne@wayne.example', name: 'Bruce Wayne' }
  const member = { email: 'clark.kent@wayne.example', name: 'Clark Kent' }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  /** Unsets the mail host and fakes the mailer and the queued-failure event for one test. */
  group.each.setup(() => {
    const host = env.get('CAPACITYLENS_MAIL_HOST')
    const signUp = env.get('CAPACITYLENS_ALLOW_OPEN_SIGN_UP')
    env.set('CAPACITYLENS_MAIL_HOST', '')
    env.set('CAPACITYLENS_ALLOW_OPEN_SIGN_UP', true)
    return () => {
      mail.restore()
      emitter.restore()
      env.set('CAPACITYLENS_MAIL_HOST', host ?? '')
      env.set('CAPACITYLENS_ALLOW_OPEN_SIGN_UP', signUp)
    }
  })

  const fakes = () => ({ mailer: mail.fake(), events: emitter.fake(['queued:mail:error']) })

  const assertNoMail = ({ mailer, events }: ReturnType<typeof fakes>) => {
    mailer.messages.assertNoneSent()
    mailer.messages.assertNoneQueued()
    events.assertNotEmitted('queued:mail:error')
  }

  test('open sign-up answers 503 and creates no account', async ({ client, assert, db }) => {
    const ownerId = await createIdentity(owner.email, { name: owner.name, password })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', 'a-studio')
    const sent = fakes()

    const response = await client
      .visit('api.new_account.store')
      .header('sec-fetch-site', 'same-origin')
      .json({ email: member.email, password, name: member.name })
      .send()

    response.assertStatus(503)
    assert.equal(firstError(response).code, 'E_MAIL_UNAVAILABLE')
    await db.assertMissing('users', { email: member.email })
    assertNoMail(sent)
  })

  test('password change, owner reset and account deletion succeed without mail', async ({
    client,
  }) => {
    const ownerId = await createIdentity(owner.email, { name: owner.name, password })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', 'a-studio')
    await createIdentity(member.email, { name: member.name, password })
    const sent = fakes()

    const { cookie } = await signInThroughRoute(client, owner.email, password)
    const changed = await withSessionCookie(client.visit('api.password.update'), cookie)
      .json({ currentPassword: password, newPassword: 'another-batman-2026' })
      .send()
    changed.assertStatus(200)

    // The offline `owner:reset-password` recovery prints the link instead of mailing it.
    const issued = await accountKit.operator.resetLink({ email: owner.email, deliver: 'print' })
    const reset = await client
      .visit('api.password_resets.update')
      .header('sec-fetch-site', 'same-origin')
      .json({ token: linkToken(issued.url!), newPassword: 'third-batman-2026' })
      .send()
    reset.assertStatus(200)

    const signedIn = await signInThroughRoute(client, member.email, password)
    const deleted = await withSessionCookie(client.visit('api.account.destroy'), signedIn.cookie)
      .json({ currentPassword: password })
      .send()
    deleted.assertStatus(200)

    assertNoMail(sent)
  })
})
