import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import limiter from '@adonisjs/limiter/services/main'
import accountKit from '@kevinjohn/adonisjs-account-kit/services/main'
import { fakeAccountKit } from '@kevinjohn/adonisjs-account-kit/testing'
import { E_ACCOUNT_KIT_DELIVERY } from '@kevinjohn/adonisjs-account-kit/errors'
import env from '#start/env'
import { resetState } from '#tests/helpers/state_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import {
  withSessionCookie,
  signedInAs,
  createFixtureCompanyForOwner,
} from '#tests/helpers/authenticated_data_fixture'
import {
  bootstrapInvitation,
  rememberSessionCookie,
  createIdentity,
} from '#tests/helpers/identities'
import { captureMail, clearIdentities, expectStatus } from '#tests/helpers/identities'
import { requestBarrier } from '#tests/helpers/request_barrier'
import { MembershipFactory } from '#database/factories/membership_factory'
import type { ApiClient } from '@japa/api-client'
import { errorBody, firstError } from '#tests/helpers/http_errors'

test.group('company invitations', (group) => {
  const companyId = 'a-studio'
  const owner = 'bruce.wayne@wayne.example'
  const invitee = 'clark.kent@wayne.example'
  const password = 'Q7v!m2Za'

  const extractInvitationToken = (inviteUrl: string): string => {
    const hash = new URL(inviteUrl).hash
    const match = /^#token=(.+)$/.exec(hash)
    if (!match?.[1]) throw new Error('Expected #token= fragment in invitation link')
    return decodeURIComponent(match[1])
  }

  async function company() {
    const ownerId = await createIdentity(owner, { name: 'Bruce Wayne' })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
    return ownerId
  }

  async function member(email: string, role: 'admin' | 'editor' | 'viewer') {
    const userId = await createIdentity(email)
    await MembershipFactory.merge({ scopeId: companyId, userId, role }).create()
    return userId
  }

  const invite = (client: ApiClient, user: User, email: string, role = 'editor') =>
    signedInAs(client.visit('api.invitations.store'), user)
      .timeout({ response: 10000, deadline: 15000 })
      // The role is deliberately untyped so a test can send `owner` and reach the refusal.
      .json({ companyId, email, role } as never)
      .send()

  const readPreview = (client: ApiClient, token: string) =>
    client
      .visit('api.invitation_links.show')
      .header('sec-fetch-site', 'same-origin')
      .json({ token })
      .send()

  const accept = (
    client: ApiClient,
    token: string,
    options: { name?: string; password?: string } = {}
  ) =>
    client
      .visit('api.invitation_acceptances.store')
      .header('sec-fetch-site', 'same-origin')
      .json({ token, name: options.name ?? 'Clark Kent', password: options.password ?? password })
      .send()

  /** The field each error of a framework validation failure names. */
  const failedFields = (body: unknown) =>
    (body as { errors: Array<{ field: string }> }).errors.map(({ field }) => field)

  async function revision() {
    const row = await db.from('company_planning_revisions').where('company_id', companyId).first()
    return Number(row?.revision)
  }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  test('an emailed invitation previews without spending, accepts once into its role and is admitted at once', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    using mail = captureMail()
    const ownerUser = await User.findOrFail(await company())
    const sent = await invite(client, ownerUser, 'Clark.Kent@Wayne.example')
    sent.assertStatus(201)
    assert.include(sent.body().data, { role: 'editor', preauthEmail: invitee, emailed: true })
    assert.notProperty(sent.body().data, 'inviteUrl')
    const listed = await signedInAs(
      client.visit('api.invitations.index', { companyId }),
      ownerUser
    ).send()
    assert.deepEqual(
      listed.body().data.map((row) => row.preauthEmail),
      [invitee]
    )
    const token = mail.tokenFor(invitee)
    await expectStatus(
      client
        .visit('api.invitation_links.show')
        .qs({ token })
        .header('sec-fetch-site', 'same-origin')
        .json({} as never)
        .send(),
      422
    )
    await expectStatus(
      client
        .visit('api.invitation_acceptances.store')
        .qs({ token })
        .header('sec-fetch-site', 'same-origin')
        .json({ name: 'Clark Kent', password } as never)
        .send(),
      422
    )
    for (let look = 0; look < 2; look++) {
      const preview = await readPreview(client, token)
      preview.assertStatus(200)
      assert.deepEqual(preview.body().data, {
        companyId,
        companyName: 'Wayne Enterprises',
        role: 'editor',
        email: invitee,
      })
    }
    const before = await revision()
    const shortPassword = await accept(client, token, { password: 'Q7v!m2Z' })
    shortPassword.assertStatus(422)
    const accepted = await accept(client, token)
    accepted.assertStatus(201)
    const userId = (accepted.body().data as { user: { id: string } }).user.id
    await dbAssert.assertHas('memberships', {
      user_id: userId,
      scope_id: companyId,
      role: 'editor',
      status: 'active',
    })
    assert.equal(await revision(), before + 1)
    await dbAssert.assertHas('audit_entries', {
      operation: 'invitation.accepted',
      actor_id: userId,
    })
    // Acceptance confirms the address and records the inviting Owner's approval, so the invitee
    // reaches company data at once without a separate Request admission step.
    rememberSessionCookie(accepted)
    const inviteeCookie = accepted.cookie('adonis-session')!.value as string
    const admitted = await withSessionCookie(client.visit('api.session.show'), inviteeCookie).send()
    assert.isTrue(admitted.body().data.emailVerified)
    assert.isTrue(admitted.body().data.admission.admitted)
    assert.isFalse(admitted.body().data.membershipRequired)
    await dbAssert.assertHas('account_admissions', {
      user_id: userId,
      approval_status: 'approved',
      approval_actor_id: ownerUser.id,
      invited_role: 'editor',
    })
    await expectStatus(
      withSessionCookie(client.visit('api.planning.show', { companyId }), inviteeCookie).send(),
      200
    )
    await expectStatus(accept(client, token), 400)
    const spent = await readPreview(client, token)
    spent.assertStatus(404)
    assert.deepEqual(spent.body(), errorBody('E_INVALID_TOKEN', 'This link is invalid or expired.'))
  })

  for (const change of [{ role: 'viewer' }, { status: 'suspended' }] as const) {
    test(`an invitation from an Admin since changed to ${JSON.stringify(change)} leaves the invitee waiting`, async ({
      client,
      assert,
      db: dbAssert,
    }) => {
      using mail = captureMail()
      await company()
      const adminId = await member('diana.prince@wayne.example', 'admin')
      const sent = await invite(client, await User.findOrFail(adminId), invitee)
      sent.assertStatus(201)
      await db.from('memberships').where('user_id', adminId).update(change)
      const accepted = await accept(client, mail.tokenFor(invitee))
      accepted.assertStatus(201)
      const userId = (accepted.body().data as { user: { id: string } }).user.id
      rememberSessionCookie(accepted)
      const inviteeCookie = accepted.cookie('adonis-session')!.value as string
      const session = await withSessionCookie(
        client.visit('api.session.show'),
        inviteeCookie
      ).send()
      assert.isFalse(session.body().data.admission.admitted)
      await dbAssert.assertHas('account_admissions', {
        user_id: userId,
        invited_role: 'editor',
        approval_status: null,
      })
      await expectStatus(
        withSessionCookie(client.visit('api.planning.show', { companyId }), inviteeCookie).send(),
        403
      )
    })
  }

  test('a company invitation is stored with its company and one without a company is refused', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    using mail = captureMail()
    const ownerId = await company()
    const ownerUser = await User.findOrFail(ownerId)
    const sent = await invite(client, ownerUser, invitee)
    sent.assertStatus(201)
    assert.equal(mail.count(invitee), 1)
    await dbAssert.assertHas('account_invitations', { email: invitee }, 1)
    await dbAssert.assertHas('account_invitations', {
      email: invitee,
      scope: companyId,
      role: 'editor',
    })
    // Only the operator issues an invitation without a company; a member's send needs one.
    await assert.rejects(() =>
      accountKit.invitations.send({
        actorId: ownerId,
        email: 'diana.prince@wayne.example',
        role: 'editor',
      })
    )
    await assert.rejects(() =>
      accountKit.invitations.send({
        actorId: ownerId,
        email: 'diana.prince@wayne.example',
        role: 'editor',
        scope: 'a-lexcorp',
      })
    )
    await dbAssert.assertCount('account_invitations', 1)
  })

  test('acceptance joins the invitation company with the invited role; an operator invitation adds nothing', async ({
    client,
    db: dbAssert,
  }) => {
    using mail = captureMail()
    const ownerUser = await User.findOrFail(await company())
    const sent = await invite(client, ownerUser, invitee, 'admin')
    sent.assertStatus(201)
    const token = mail.tokenFor(invitee)
    // The operator's invitation carries no company; one acceptance spends both.
    await bootstrapInvitation(invitee)
    await dbAssert.assertHas('account_invitations', { email: invitee }, 2)
    const accepted = await accept(client, token)
    accepted.assertStatus(201)
    const userId = (accepted.body().data as { user: { id: string } }).user.id
    await dbAssert.assertHas('memberships', { user_id: userId }, 1)
    await dbAssert.assertHas('memberships', {
      user_id: userId,
      scope_id: companyId,
      role: 'admin',
      status: 'active',
    })
    await dbAssert.assertMissing('account_invitations', { email: invitee })
    await expectStatus(accept(client, token), 400)
  })

  test('the operator invitation alone creates no membership once the company exists', async ({
    client,
    db: dbAssert,
  }) => {
    await company()
    const accepted = await accept(client, await bootstrapInvitation(invitee))
    accepted.assertStatus(201)
    const userId = (accepted.body().data as { user: { id: string } }).user.id
    await dbAssert.assertMissing('memberships', { user_id: userId })
    await dbAssert.assertMissing('audit_entries', {
      actor_id: userId,
      operation: 'invitation.accepted',
    })
  })

  test('only Owners and Admins invite, never as Owner, and unconfigured mail returns a one-time copyable link', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const ownerUser = await User.findOrFail(await company())
    const adminUser = await User.findOrFail(await member('diana.prince@wayne.example', 'admin'))
    const editorUser = await User.findOrFail(await member('barry.allen@wayne.example', 'editor'))
    const createdWithoutMail = await invite(client, ownerUser, invitee)
    createdWithoutMail.assertStatus(201)
    assert.equal(createdWithoutMail.header('cache-control'), 'no-store')
    assert.equal(createdWithoutMail.header('referrer-policy'), 'no-referrer')
    const linkData = createdWithoutMail.body().data as {
      id: number
      role: string
      preauthEmail: string
      emailed: boolean
      inviteUrl?: string
    }
    assert.include(linkData, { role: 'editor', preauthEmail: invitee, emailed: false })
    assert.isString(linkData.inviteUrl)
    const firstToken = extractInvitationToken(linkData.inviteUrl!)
    const preview = await readPreview(client, firstToken)
    preview.assertStatus(200)
    assert.deepEqual(preview.body().data, {
      companyId,
      companyName: 'Wayne Enterprises',
      role: 'editor',
      email: invitee,
    })

    // Regenerating without mail rotates the link and returns the fresh one-time URL.
    const rotated = await signedInAs(
      client.visit('api.invitation_deliveries.store', { companyId, id: linkData.id }),
      ownerUser
    ).send()
    rotated.assertStatus(200)
    assert.equal(rotated.header('cache-control'), 'no-store')
    assert.equal(rotated.header('referrer-policy'), 'no-referrer')
    const rotatedData = rotated.body().data as { emailed: boolean; inviteUrl?: string }
    assert.isFalse(rotatedData.emailed)
    assert.isString(rotatedData.inviteUrl)
    const rotatedToken = extractInvitationToken(rotatedData.inviteUrl!)
    assert.notEqual(rotatedToken, firstToken)
    await expectStatus(readPreview(client, firstToken), 404)
    await expectStatus(readPreview(client, rotatedToken), 200)

    // Listing open invitations never exposes the acceptance URL or bearer token.
    const listed = await signedInAs(
      client.visit('api.invitations.index', { companyId }),
      ownerUser
    ).send()
    listed.assertStatus(200)
    const listedBody = JSON.stringify(listed.body())
    assert.notInclude(listedBody, rotatedToken)
    assert.notInclude(listedBody, 'inviteUrl')

    // Accepting the rotated copyable link creates the member account and refuses reuse.
    const accepted = await accept(client, rotatedToken)
    accepted.assertStatus(201)
    await expectStatus(accept(client, rotatedToken), 400)
    const spent = await readPreview(client, rotatedToken)
    spent.assertStatus(404)
    assert.deepEqual(spent.body(), errorBody('E_INVALID_TOKEN', 'This link is invalid or expired.'))

    // Clean up accepted test user so the remaining SMTP-configured assertions below start cleanly.
    const acceptedUser = await User.findByOrFail('email', invitee)
    await db.from('memberships').where('user_id', acceptedUser.id).delete()
    await db.from('account_admissions').where('user_id', acceptedUser.id).delete()
    await db.from('account_sessions').where('user_id', acceptedUser.id).delete()
    await db.from('account_invitations').where('email', invitee).delete()
    await acceptedUser.delete()

    using mail = captureMail()
    await expectStatus(invite(client, ownerUser, invitee, 'owner'), 422)
    await expectStatus(invite(client, editorUser, invitee), 403)
    await expectStatus(invite(client, adminUser, invitee, 'admin'), 201)
    await expectStatus(invite(client, ownerUser, 'diana.prince@wayne.example'), 409)
    await dbAssert.assertCount('account_invitations', 1)
    assert.equal(mail.count(invitee), 1)
  })

  test('a failed invitation email reports the committed invitation without repeating it', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    using mail = captureMail()
    const { mailer } = mail
    const ownerUser = await User.findOrFail(await company())
    mailer.sendLater = async () => {
      throw new Error('The mail transport refused the message.')
    }
    const sent = await invite(client, ownerUser, invitee)
    sent.assertStatus(202)
    assert.deepEqual(sent.body().data, { committed: true, emailed: false })
    await dbAssert.assertCount('account_invitations', 1)
    const listed = await signedInAs(
      client.visit('api.invitations.index', { companyId }),
      ownerUser
    ).send()
    const { id } = listed.body().data[0]
    const resent = await signedInAs(
      client.visit('api.invitation_deliveries.store', { companyId, id }),
      ownerUser
    ).send()
    resent.assertStatus(202)
    assert.deepEqual(resent.body().data, { committed: true, emailed: false })
  })

  test('an acceptance whose follow-up failed sends the person to sign in', async ({
    client,
    cleanup,
    assert,
  }) => {
    const fake = await fakeAccountKit(app, {
      invitations: {
        accept: async () => {
          throw new E_ACCOUNT_KIT_DELIVERY('The welcome notification failed.')
        },
      },
    })
    cleanup(() => fake.restore())
    const accepted = await accept(client, 'committed-token')
    accepted.assertStatus(202)
    assert.deepEqual(accepted.body().data, { accepted: true, signInRequired: true })
  })

  test('accepting an invitation for an address that already has an unconfirmed account says so', async ({
    client,
    assert,
  }) => {
    using mail = captureMail()
    const ownerUser = await User.findOrFail(await company())
    await expectStatus(invite(client, ownerUser, invitee), 201)
    // Open sign-up created the account after the invitation was sent; its address is unconfirmed.
    await createIdentity(invitee, { verified: false, admitted: false })

    const response = await accept(client, mail.tokenFor(invitee))

    response.assertStatus(409)
    assert.deepEqual(response.body(), {
      errors: [
        {
          code: 'E_EMAIL_IN_USE',
          message: 'An account already uses this email. Sign in or reset your password.',
        },
      ],
    })
    assert.equal(response.header('cache-control'), 'no-store')
    assert.equal(response.header('referrer-policy'), 'no-referrer')
  })

  test('a malformed invitation id or link token answers the framework validation failure', async ({
    client,
    assert,
  }) => {
    const ownerUser = await User.findOrFail(await company())
    for (const id of ['abc', '0', '1.5', '9007199254740992']) {
      for (const route of ['api.invitation_deliveries.store', 'api.invitations.destroy'] as const) {
        const response = await signedInAs(client.visit(route, { companyId, id }), ownerUser).send()
        response.assertStatus(422)
        assert.deepEqual(failedFields(response.body()), ['params.id'], `${route} ${id}`)
      }
    }
    const token = 'x'.repeat(513)
    for (const response of [await readPreview(client, token), await accept(client, token)]) {
      response.assertStatus(422)
      assert.deepEqual(failedFields(response.body()), ['token'])
    }
  })

  test('a resent invitation replaces its link and a revoked one stops working', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    using mail = captureMail()
    const ownerUser = await User.findOrFail(await company())
    const sent = await invite(client, ownerUser, invitee)
    const first = mail.tokenFor(invitee)
    const { id } = sent.body().data as { id: number }
    const resent = await signedInAs(
      client.visit('api.invitation_deliveries.store', { companyId, id }),
      ownerUser
    ).send()
    resent.assertStatus(200)
    const second = mail.tokenFor(invitee)
    assert.notEqual(second, first)
    await expectStatus(readPreview(client, first), 404)
    env.set('CAPACITYLENS_MAIL_HOST', '')
    const rotatedWithoutMail = await signedInAs(
      client.visit('api.invitation_deliveries.store', { companyId, id }),
      ownerUser
    ).send()
    rotatedWithoutMail.assertStatus(200)
    const third = extractInvitationToken(
      (rotatedWithoutMail.body().data as { inviteUrl?: string }).inviteUrl!
    )
    assert.notEqual(third, second)
    await expectStatus(readPreview(client, second), 404)
    env.set('CAPACITYLENS_MAIL_HOST', 'mail.wayne.example')
    await expectStatus(readPreview(client, third), 200)
    const revoked = await signedInAs(
      client.visit('api.invitations.destroy', { companyId, id }),
      ownerUser
    ).send()
    revoked.assertStatus(204)
    await expectStatus(accept(client, third), 400)
    await dbAssert.assertMissing('users', { email: invitee })
  })

  test('an expired invitation is not resent, whatever its row still holds', async ({
    client,
    assert,
  }) => {
    using mail = captureMail()
    const ownerUser = await User.findOrFail(await company())
    const sent = await invite(client, ownerUser, invitee)
    const first = mail.tokenFor(invitee)
    const { id } = sent.body().data as { id: number }
    // Expires the stored row in its own timestamp format, as the clock would.
    await db
      .from('account_invitations')
      .where('id', id)
      .update({ expires_at: db.raw('created_at') })

    const resent = await signedInAs(
      client.visit('api.invitation_deliveries.store', { companyId, id }),
      ownerUser
    ).send()

    resent.assertStatus(404)
    assert.equal(firstError(resent).code, 'E_ACCOUNT_KIT_INVITATION_NOT_FOUND')
    assert.equal(mail.count(invitee), 1)
    assert.equal(mail.tokenFor(invitee), first)
  })

  test('concurrent acceptances of one link create one identity and one membership', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    using mail = captureMail()
    const ownerUser = await User.findOrFail(await company())
    await invite(client, ownerUser, invitee)
    const token = mail.tokenFor(invitee)
    const results = await Promise.all([accept(client, token), accept(client, token)])
    assert.deepEqual(results.map((result) => result.status()).sort(), [201, 400])
    await dbAssert.assertHas('users', { email: invitee }, 1)
    await dbAssert.assertHas('memberships', { scope_id: companyId }, 2)
  })

  test('acceptance canonicalizes display-name whitespace and rejects disallowed characters', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    using mail = captureMail()
    const ownerUser = await User.findOrFail(await company())
    await invite(client, ownerUser, invitee)
    const token = mail.tokenFor(invitee)

    const rejected = await accept(client, token, { name: 'Clark 🚀' })
    rejected.assertStatus(422)
    assert.deepEqual(failedFields(rejected.body()), ['name'])

    const accepted = await accept(client, token, { name: '  Clark   Kent  ' })
    accepted.assertStatus(201)
    await dbAssert.assertHas('users', { email: invitee, display_name: 'Clark Kent' }, 1)
  })

  test('a sender demoted after manager approval cannot insert or email an invitation', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    using mail = captureMail()
    await company()
    const adminId = await member('diana.prince@wayne.example', 'admin')
    const adminUser = await User.findOrFail(adminId)
    const original = accountKit.invitations.send.bind(accountKit.invitations)
    const barrier = requestBarrier()
    using fake = await fakeAccountKit(app, {
      invitations: {
        send: async (input: Parameters<typeof original>[0]) => {
          await barrier.pause()
          return original(input)
        },
      },
    })
    void fake
    const audits = await db.from('audit_entries')
    const before = await revision()
    const pending = invite(client, adminUser, invitee)
    try {
      await barrier.entered()
      await db.from('memberships').where('user_id', adminId).update({ role: 'viewer' })
      barrier.release()
      const refused = await pending
      refused.assertStatus(403)
      await dbAssert.assertCount('account_invitations', 0)
      assert.equal(mail.count(invitee), 0)
      assert.equal(await revision(), before)
      assert.deepEqual(await db.from('audit_entries'), audits)
    } finally {
      barrier.release()
      await pending
    }
  })
})
