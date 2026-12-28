import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import limiter from '@adonisjs/limiter/services/main'
import { resetState } from '#tests/helpers/state_fixture'
import { freshDatabase } from '#tests/helpers/fresh_database'
import {
  signedInAs,
  withSessionCookie,
  createFixtureCompanyForOwner,
} from '#tests/helpers/authenticated_data_fixture'
import {
  clearIdentities,
  signInThroughRoute,
  expectStatus,
  createIdentity,
} from '#tests/helpers/identities'
import { MemberResourceFactory } from '#database/factories/member_resource_factory'
import { MembershipFactory } from '#database/factories/membership_factory'
import { readPlanningRevision } from '#tests/helpers/data/planning_revision'
import type { ApiClient } from '@japa/api-client'

test.group('account deletion', (group) => {
  const companyId = 'a-studio'
  const owner = { email: 'bruce.wayne@wayne.example', password: 'batman-secret-2026' }
  const editor = { email: 'dick.grayson@wayne.example', password: 'nightwing-secret-2026' }

  const deleteAccount = (client: ApiClient, cookie: string, currentPassword: string) =>
    withSessionCookie(client.visit('api.account.destroy'), cookie).json({ currentPassword }).send()
  const companies = (client: ApiClient, cookie: string) =>
    withSessionCookie(client.visit('api.companies.index'), cookie).send()

  async function company() {
    const ownerId = await createIdentity(owner.email, {
      name: 'Bruce Wayne',
      password: owner.password,
    })
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
    return ownerId
  }

  async function editorMember() {
    const userId = await createIdentity(editor.email, {
      name: 'Dick Grayson',
      password: editor.password,
    })
    const now = new Date().toISOString()
    await MembershipFactory.merge({ scopeId: companyId, userId, role: 'editor' }).create()
    await db.table('account_invitations').insert({
      email: 'barbara.gordon@wayne.example',
      scope: '',
      role: 'viewer',
      inviter_id: userId,
      token_hash: 'a'.repeat(64),
      expires_at: '2999-01-01T00:00:00.000Z',
      created_at: now,
      updated_at: now,
    })
    await MemberResourceFactory.merge({
      id: 'link-dick-person',
      companyId,
      userId,
      resourceId: 'person-dick',
      revision: 'test',
    }).create()
    return userId
  }

  async function rowsFor(userId: string) {
    return {
      users: await db.from('users').where('id', userId),
      memberships: await db.from('memberships').where('user_id', userId),
      links: await db.from('account_member_resources').where('user_id', userId),
      admissions: await db.from('account_admissions').where('user_id', userId),
      sessions: await db.from('account_sessions').where('user_id', userId),
    }
  }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await db.from('account_member_resources').delete()
    await clearIdentities()
    await limiter.clear()
  })

  test('a member deletes their account with their memberships and member link', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    await company()
    const userId = await editorMember()
    const { cookie } = await signInThroughRoute(client, editor.email, editor.password)
    const before = await rowsFor(userId)
    assert.lengthOf(before.memberships, 1)
    assert.lengthOf(before.links, 1)
    assert.lengthOf(before.admissions, 1)
    assert.lengthOf(before.sessions, 1)

    const deleted = await deleteAccount(client, cookie, editor.password)
    deleted.assertStatus(200)
    deleted.assertBodyContains({ data: { ok: true, signedOut: true } })

    const after = await rowsFor(userId)
    assert.lengthOf(after.users, 0)
    assert.lengthOf(after.memberships, 0)
    assert.lengthOf(after.links, 0)
    assert.lengthOf(after.admissions, 0)
    assert.lengthOf(after.sessions, 0)
    await expectStatus(companies(client, cookie), 401)
    await dbAssert.assertHas(
      'audit_entries',
      { company_id: companyId, operation: 'identity.deleted', actor_id: userId },
      1
    )
    // The company and its Owner are untouched.
    await dbAssert.assertHas('memberships', { scope_id: companyId }, 1)
    // Invitations the person sent stay acceptable without naming them.
    await dbAssert.assertCount('account_invitations', 1)
    await dbAssert.assertHas('account_invitations', { inviter_id: null })
  })

  test('account deletion removes links and records changes in each company', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const ownerId = await company()
    const userId = await editorMember()
    const otherCompanyId = 'a-loft'
    await createFixtureCompanyForOwner(ownerId, 'Stark Industries', otherCompanyId)
    await MembershipFactory.merge({ scopeId: otherCompanyId, userId, role: 'editor' }).create()
    await MemberResourceFactory.merge([
      { companyId: otherCompanyId, userId, resourceId: 'person-dick-loft', revision: 'shared' },
      { companyId, userId: ownerId, resourceId: 'person-bruce', revision: 'owner-link' },
    ]).createMany(2)
    const companyIds = [companyId, otherCompanyId]
    const revisions = await Promise.all(companyIds.map((id) => readPlanningRevision(id)))
    const before = await rowsFor(userId)
    assert.lengthOf(before.memberships, 2)
    assert.lengthOf(before.links, 2)

    const { cookie } = await signInThroughRoute(client, editor.email, editor.password)
    const deleted = await deleteAccount(client, cookie, editor.password)
    deleted.assertStatus(200)
    const after = await rowsFor(userId)
    assert.lengthOf(after.users, 0)
    assert.lengthOf(after.memberships, 0)
    assert.lengthOf(after.links, 0)
    for (const [index, id] of companyIds.entries()) {
      await dbAssert.assertHas(
        'audit_entries',
        { company_id: id, operation: 'identity.deleted', actor_id: userId, entity_id: userId },
        1
      )
      assert.equal(await readPlanningRevision(id), revisions[index]! + 1)
    }
    await dbAssert.assertHas('account_member_resources', {
      company_id: companyId,
      user_id: ownerId,
      resource_id: 'person-bruce',
      revision: 'owner-link',
    })
  })

  test('an Owner is refused until ownership is transferred', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const ownerId = await company()
    const { cookie } = await signInThroughRoute(client, owner.email, owner.password)

    const refused = await deleteAccount(client, cookie, owner.password)
    refused.assertStatus(409)
    refused.assertBodyContains({ errors: [{ code: 'E_ACCESS_CONTROL_LAST_OWNER' }] })
    // The password was confirmed and the confirmation spent before Account Kit refused.
    const confirmation = { user_id: ownerId, operation: 'delete-account' }
    await dbAssert.assertHas('password_confirmations', confirmation, 1)
    await dbAssert.assertMissing('password_confirmations', { ...confirmation, consumed_at: null })

    const after = await rowsFor(ownerId)
    assert.lengthOf(after.users, 1)
    assert.lengthOf(after.memberships, 1)
    assert.lengthOf(after.admissions, 1)
    await expectStatus(companies(client, cookie), 200)
  })

  test('a wrong password or malformed body changes nothing', async ({ client, assert }) => {
    await company()
    const userId = await editorMember()
    const { cookie } = await signInThroughRoute(client, editor.email, editor.password)

    const wrong = await deleteAccount(client, cookie, 'not-the-password-2026')
    wrong.assertStatus(403)
    wrong.assertBodyContains({ errors: [{ code: 'E_PASSWORD_CONFIRMATION_DENIED' }] })
    const malformed = await signedInAs(
      client.visit('api.account.destroy'),
      await User.findOrFail(userId)
    )
      // Deliberately outside the generated body type, to reach the server's refusal.
      .json({ currentPassword: editor.password, extra: true } as never)
      .send()
    malformed.assertStatus(422)

    const after = await rowsFor(userId)
    assert.lengthOf(after.users, 1)
    assert.lengthOf(after.memberships, 1)
    assert.lengthOf(after.links, 1)
    await expectStatus(companies(client, cookie), 200)
  })

  test('a signed-out request is refused', async ({ client }) => {
    await company()
    const response = await client
      .visit('api.account.destroy')
      .header('sec-fetch-site', 'same-origin')
      .json({ currentPassword: owner.password })
      .send()
    response.assertStatus(401)
  })
})
