import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'
import {
  withSessionCookie,
  signedInAs,
  createFixtureCompanyForOwner,
} from '#tests/helpers/authenticated_data_fixture'
import {
  captureMail,
  clearIdentities,
  createUser,
  signUpAndInThroughRoute,
} from '#tests/helpers/identities'
import { MembershipFactory } from '#database/factories/membership_factory'
import type { ApiClient } from '@japa/api-client'
import User from '#models/user'
import { password } from '#tests/helpers/membership/members'
import { firstError } from '#tests/helpers/http_errors'

/**
 * What the server does when the browser repeats an account operation after an unknown outcome,
 * with the same operation headers or a fresh pair (issue #2454).
 */
test.group('account operation retries', (group) => {
  /** The company the account-operation retry specs work in. */
  const companyId = 'a-studio'

  /** A numbered pair of account-operation headers. */
  const operation = (n: number) => ({
    'x-account-operation-id': `retry-command-${String(n).padStart(4, '0')}`,
    'idempotency-key': `retry-idempotency-${String(n).padStart(4, '0')}`,
  })

  /** The refusal code of a typed response. */
  const codeOf = (response: { body(): unknown }) => firstError(response).code

  /**
   * Signs a person up and in through the route; returns their id, sign-in cookie and model. The
   * cookie carries the session a password confirmation is bound to.
   */
  async function signedUpPerson(client: ApiClient, email: string, name: string) {
    const response = await signUpAndInThroughRoute(client, { email, password, name })
    response.assertStatus(200)
    const row = await db.from('users').where('email', email).firstOrFail()
    return {
      id: String(row.id),
      cookie: response.cookie('adonis-session')!.value as string,
      user: await User.findOrFail(row.id),
    }
  }

  /** A company with a signed-in Owner and an Admin member. */
  async function retryCompany(client: ApiClient) {
    const owner = await signedUpPerson(client, 'bruce.wayne@wayne.example', 'Bruce Wayne')
    await createFixtureCompanyForOwner(owner.id, 'Wayne Enterprises', companyId)
    const admin = await createUser({
      email: 'clark.kent@wayne.example',
      password,
      name: 'Clark Kent',
    })
    await MembershipFactory.merge({ scopeId: companyId, userId: admin.id, role: 'admin' }).create()
    return { owner, admin }
  }

  /** Requests a password confirmation for transferring the company to `toUserId`. */
  async function transferConfirmation(client: ApiClient, cookie: string, toUserId: string) {
    return withSessionCookie(client.visit('api.password_confirmations.store'), cookie)
      .header('sec-fetch-site', 'same-origin')
      .json({ action: 'transfer-ownership', companyId, intent: { toUserId }, password })
      .send()
  }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await clearIdentities()
    await limiter.clear()
  })

  test('a repeated invitation with a fresh key is refused as pending and sends no second email', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    using mail = captureMail()
    const { owner } = await retryCompany(client)
    const invitee = 'diana.prince@wayne.example'
    const invite = (headers: Record<string, string>) =>
      signedInAs(client.visit('api.invitations.store'), owner.user)
        .headers(headers)
        .json({ companyId, email: invitee, role: 'editor' })
        .send()

    const first = await invite(operation(1))
    first.assertStatus(201)
    // The route ignores the operation headers: the same key, a fresh key and none answer alike,
    // refused by the pending invitation until the recipient throttle answers first.
    for (const headers of [operation(1), operation(2)]) {
      const repeat = await invite(headers)
      repeat.assertStatus(409)
      assert.equal(codeOf(repeat), 'E_ACCOUNT_KIT_INVITATION_PENDING')
    }
    const throttled = await invite({})
    throttled.assertStatus(429)
    assert.equal(codeOf(throttled), 'E_ACCOUNT_KIT_THROTTLED')
    await dbAssert.assertHas('account_invitations', { email: invitee }, 1)
    assert.equal(mail.count(invitee), 1)
    // Invitations record no receipt.
    await dbAssert.assertCount('request_receipts', 0)
  })

  test('a repeated invitation revocation, with the same or a fresh key, is not found', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    using mail = captureMail()
    const { owner } = await retryCompany(client)
    const sent = await signedInAs(client.visit('api.invitations.store'), owner.user)
      .json({ companyId, email: 'diana.prince@wayne.example', role: 'editor' })
      .send()
    sent.assertStatus(201)
    assert.equal(mail.count('diana.prince@wayne.example'), 1)
    const { id } = await db.from('account_invitations').firstOrFail()
    const revoke = (n: number) =>
      signedInAs(client.visit('api.invitations.destroy', { companyId, id }), owner.user)
        .headers(operation(n))
        .send()

    const revoked = await revoke(1)
    revoked.assertStatus(204)
    // The route records no receipt, so even the same key is answered afresh, never replayed.
    for (const n of [1, 2]) {
      const repeat = await revoke(n)
      repeat.assertStatus(404)
      assert.equal(codeOf(repeat), 'E_ACCOUNT_KIT_INVITATION_NOT_FOUND')
    }
    await dbAssert.assertCount('account_invitations', 0)
    // Revocation records no receipt.
    await dbAssert.assertCount('request_receipts', 0)
  })

  test('a repeated status change with a fresh key answers the same result without a second effect', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { owner, admin } = await retryCompany(client)
    const suspend = (n: number) =>
      signedInAs(
        client.visit('api.member_status.update', { companyId, userId: admin.id }),
        owner.user
      )
        .headers(operation(n))
        .json({ status: 'suspended' })
        .send()

    const first = await suspend(1)
    first.assertStatus(200)
    const repeat = await suspend(2)
    repeat.assertStatus(200)
    assert.deepEqual(repeat.body().data, first.body().data)
    await dbAssert.assertHas(
      'audit_entries',
      { operation: 'member.status_changed', entity_id: admin.id },
      1
    )
  })

  test('ownership transfer: a stored key with a new confirmation replays or runs, never conflicts', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { owner, admin } = await retryCompany(client)
    const transfer = (confirmationId: string) =>
      withSessionCookie(client.visit('api.ownership_transfers.store', { companyId }), owner.cookie)
        .headers(operation(1))
        .json({ toUserId: admin.id, confirmationId })
        .send()

    // An attempt that fails before commit leaves no receipt, so the stored key runs afresh.
    const refused = await transfer('00000000-0000-4000-8000-000000000000')
    refused.assertStatus(403)
    assert.equal(codeOf(refused), 'E_PASSWORD_CONFIRMATION_REQUIRED')
    await dbAssert.assertCount('request_receipts', 0)

    const firstProof = await transferConfirmation(client, owner.cookie, admin.id)
    firstProof.assertStatus(200)
    const committed = await transfer(firstProof.body().data.confirmationId)
    committed.assertStatus(200)

    // After a committed transfer whose answer was lost, the former Owner cannot obtain a new
    // confirmation; the stored key replays the receipt without reading the confirmation at all.
    const secondProof = await transferConfirmation(client, owner.cookie, admin.id)
    secondProof.assertStatus(403)
    assert.equal(codeOf(secondProof), 'E_PASSWORD_CONFIRMATION_REQUIRED')
    const replayed = await transfer('00000000-0000-4000-8000-000000000001')
    replayed.assertStatus(200)
    assert.deepEqual(replayed.body().data, committed.body().data)

    // A fresh key instead finds the caller is no longer Owner.
    const fresh = await withSessionCookie(
      client.visit('api.ownership_transfers.store', { companyId }),
      owner.cookie
    )
      .headers(operation(2))
      .json({ toUserId: admin.id, confirmationId: firstProof.body().data.confirmationId })
      .send()
    fresh.assertStatus(403)
    assert.equal(codeOf(fresh), 'E_IDENTITY_AUTHORIZATION_DENIED')
    await dbAssert.assertHas('audit_entries', { operation: 'ownership.transferred' }, 1)
  })
})
