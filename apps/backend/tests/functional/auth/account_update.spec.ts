import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import type { BaseMail } from '@adonisjs/mail'
import mail from '@adonisjs/mail/services/main'
import limiter from '@adonisjs/limiter/services/main'
import { MAX_NAME_LENGTH } from '@capacitylens/shared/lib/strings'
import env from '#start/env'
import User from '#models/user'
import { MailDeliveryService } from '#services/mail_delivery_service'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'
import {
  createFixtureCompanyForOwner,
  signedInAs,
  withSessionCookie,
} from '#tests/helpers/authenticated_data_fixture'
import { clearIdentities, createIdentity, signInThroughRoute } from '#tests/helpers/identities'
import { captureLogs } from '#tests/helpers/data/log_capture'
import { firstError } from '#tests/helpers/http_errors'
import { MembershipFactory } from '#database/factories/membership_factory'

test.group('account display name update', (group) => {
  const companyId = 'a-studio'
  const owner = {
    email: 'bruce.wayne@wayne.example',
    name: 'Bruce Wayne',
    password: 'batman-secret-2026',
  }
  const member = {
    email: 'dick.grayson@wayne.example',
    name: 'Dick Grayson',
    password: 'nightwing-secret-2026',
  }

  /** Sets the mail host and fakes the mailer; disposing restores both. */
  function mailWith(host: string) {
    const previous = env.get('CAPACITYLENS_MAIL_HOST')
    env.set('CAPACITYLENS_MAIL_HOST', host)
    const fake = mail.fake()
    return {
      sent: () => fake.mails.sent().map((sent) => sent.message),
      [Symbol.dispose]() {
        mail.restore()
        env.set('CAPACITYLENS_MAIL_HOST', previous ?? '')
      },
    }
  }

  const updateAccount = (client: ApiClient, user: User, body: Record<string, unknown>) =>
    signedInAs(client.visit('api.account.update'), user)
      .json(body as { name: string })
      .send()

  async function seedOwner() {
    const ownerId = await createIdentity(owner.email, {
      name: owner.name,
      password: owner.password,
    })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
    return User.findOrFail(ownerId)
  }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  test('updates the display name, canonicalizes whitespace, persists it, and sends an escaped notification email', async ({
    client,
    assert,
    db: testDb,
  }) => {
    const ownerUser = await seedOwner()
    using mailer = mailWith('smtp.wayne.example')

    const response = await updateAccount(client, ownerUser, {
      name: '  Bruce   <Batman> & Wayne  ',
    })
    response.assertStatus(200)
    response.assertBodyContains({
      data: {
        ok: true,
        name: 'Bruce <Batman> & Wayne',
        changed: true,
        emailed: true,
      },
    })

    await testDb.assertHas('users', { id: ownerUser.id, display_name: 'Bruce <Batman> & Wayne' }, 1)

    const sent = mailer.sent()
    assert.lengthOf(sent, 1)
    const notice = sent[0]!
    assert.isTrue(notice.hasTo(owner.email))
    assert.isTrue(notice.hasSubject('Your CapacityLens display name was changed'))
    notice.assertTextIncludes('Bruce Wayne')
    notice.assertTextIncludes('Bruce <Batman> & Wayne')
    notice.assertHtmlIncludes('Bruce &lt;Batman&gt; &amp; Wayne')
    assert.notInclude(notice.toJSON().message.html as string, '<Batman>')
  })

  test('normalizes decomposed NFD names to NFC before checking length and persisting', async ({
    client,
    db: testDb,
  }) => {
    const ownerUser = await seedOwner()
    const nfd = 'e\u0301'.repeat(60)
    const nfc = nfd.normalize('NFC')

    const response = await updateAccount(client, ownerUser, { name: nfd })
    response.assertStatus(200)
    response.assertBodyContains({
      data: { ok: true, name: nfc, changed: true, emailed: false },
    })

    await testDb.assertHas('users', { id: ownerUser.id, display_name: nfc }, 1)
  })

  test('returns changed: false and sends no email when submitting the same name', async ({
    client,
    assert,
  }) => {
    const ownerUser = await seedOwner()
    using mailer = mailWith('smtp.wayne.example')

    const response = await updateAccount(client, ownerUser, { name: '  Bruce   Wayne  ' })
    response.assertStatus(200)
    response.assertBodyContains({
      data: {
        ok: true,
        name: 'Bruce Wayne',
        changed: false,
        emailed: false,
      },
    })
    assert.lengthOf(mailer.sent(), 0)
  })

  test('rejects blank, whitespace-only, over-length, disallowed characters, and extra fields with 422', async ({
    client,
    db: testDb,
  }) => {
    const ownerUser = await seedOwner()

    for (const payload of [
      { name: '' },
      { name: '   ' },
      { name: 'A'.repeat(MAX_NAME_LENGTH + 1) },
      { name: 'Bruce\nWayne' },
      { name: '\u202EBruce' },
      { name: 'Bruce 🦇' },
      { name: 'Clark Kent', email: 'clark@wayne.example' },
    ]) {
      const response = await updateAccount(client, ownerUser, payload)
      response.assertStatus(422)
    }

    await testDb.assertHas('users', { id: ownerUser.id, display_name: owner.name }, 1)
  })

  test('rejects unauthenticated requests with 401', async ({ client }) => {
    await seedOwner()
    const response = await client
      .visit('api.account.update')
      .header('sec-fetch-site', 'same-origin')
      .json({ name: 'Clark Kent' })
      .send()
    response.assertStatus(401)
  })

  test('blocks masquerading actors via accountKitAccountBlocker', async ({
    client,
    assert,
    db: testDb,
  }) => {
    const ownerUser = await seedOwner()
    const memberId = await createIdentity(member.email, {
      name: member.name,
      password: member.password,
    })
    await MembershipFactory.merge({ scopeId: companyId, userId: memberId, role: 'viewer' }).create()

    const { cookie } = await signInThroughRoute(client, owner.email, owner.password)
    const started = await withSessionCookie(
      client.visit('api.masquerade.store', { companyId }),
      cookie
    )
      .json({ targetUserId: memberId })
      .send()
    started.assertStatus(200)
    const masqueradeToken = started.body().data?.masqueradeToken as string
    assert.isString(masqueradeToken)

    const blocked = await client
      .visit('api.account.update')
      .setup((prepared) => {
        prepared.withCookie('adonis-session', cookie)
      })
      .header('sec-fetch-site', 'same-origin')
      .header('X-Masquerade-Context', masqueradeToken)
      .json({ name: 'Matches Malone' })
      .send()
    blocked.assertStatus(403)
    assert.equal(firstError(blocked)?.code, 'E_MASQUERADE_ACTION_BLOCKED')

    await testDb.assertHas('users', { id: ownerUser.id, display_name: owner.name }, 1)
  })

  test('persists the name and returns emailed: false when mail is unconfigured', async ({
    client,
    assert,
    db: testDb,
  }) => {
    const ownerUser = await seedOwner()
    using mailer = mailWith('')

    const { output, result } = await captureLogs(() =>
      updateAccount(client, ownerUser, { name: 'Matches Malone' })
    )
    result.assertStatus(200)
    result.assertBodyContains({
      data: {
        ok: true,
        name: 'Matches Malone',
        changed: true,
        emailed: false,
      },
    })
    assert.lengthOf(mailer.sent(), 0)
    assert.notInclude(output, 'ACCOUNT_NAME_NOTIFICATION_FAILED')

    await testDb.assertHas('users', { id: ownerUser.id, display_name: 'Matches Malone' }, 1)
  })

  test('keeps the committed name and logs a warning without addresses when mail delivery fails', async ({
    client,
    assert,
    db: testDb,
    swap,
  }) => {
    class FailingDelivery extends MailDeliveryService {
      isMailConfigured() {
        return true
      }
      async send(_message: BaseMail) {
        throw Object.assign(new Error('550 mailbox bruce.wayne@wayne.example rejected'), {
          code: 'EENVELOPE',
        })
      }
    }

    const ownerUser = await seedOwner()
    swap(MailDeliveryService, new FailingDelivery())

    const { output, result } = await captureLogs(() =>
      updateAccount(client, ownerUser, { name: 'Matches Malone' })
    )
    result.assertStatus(200)
    result.assertBodyContains({
      data: {
        ok: true,
        name: 'Matches Malone',
        changed: true,
        emailed: false,
      },
    })

    await testDb.assertHas('users', { id: ownerUser.id, display_name: 'Matches Malone' }, 1)
    assert.include(output, 'ACCOUNT_NAME_NOTIFICATION_FAILED')
    assert.include(output, '"err":{"category":"unexpected","errorName":"Error","code":"EENVELOPE"}')
    assert.notInclude(output, 'wayne.example')
    assert.notInclude(output, '550 mailbox')
  })
})
