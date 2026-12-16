import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import { password, userIdByEmail } from '#tests/helpers/membership/members'
import { freshDatabase } from '#tests/helpers/fresh_database'
import db from '@adonisjs/lucid/services/db'
import { resetState } from '#tests/helpers/state_fixture'
import {
  withSessionCookie,
  signedInAs,
  createFixtureCompanyForOwner,
} from '#tests/helpers/authenticated_data_fixture'
import { createUser, signInThroughRoute, signUpAndInThroughRoute } from '#tests/helpers/identities'
import User from '#models/user'

test.group('company member access', (group) => {
  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await db.from('account_admissions').delete()
    await db.from('account_invitations').delete()
    await db.from('adonis_sessions').delete()
    await db.from('memberships').delete()
    await db.from('users').delete()
  })

  test('an existing company prevents sole-user setup even without memberships', async ({
    client,
    db: dbAssert,
  }) => {
    await createUser({
      email: 'bruce.wayne@wayne.example',
      password,
      name: 'Bruce Wayne',
    })
    await createFixtureCompanyForOwner(
      await userIdByEmail('bruce.wayne@wayne.example'),
      'Wayne Enterprises',
      'a-studio'
    )
    await db.from('memberships').delete()
    const response = await signedInAs(
      client.visit('api.first_company_setup.store'),
      await User.findOrFail(await userIdByEmail('bruce.wayne@wayne.example'))
    )
      .json({ name: 'Stark Industries' })
      .send()
    response.assertStatus(409)
    response.assertBodyContains({ errors: [{ code: 'E_COMPANY_SETUP_UNAVAILABLE' }] })
    await dbAssert.assertCount('companies', 1)
    await dbAssert.assertHas('companies', { id: 'a-studio' })
  })

  test('suspension blocks the company until restored', async ({ client }) => {
    await createUser({
      email: 'bruce.wayne@wayne.example',
      password,
      name: 'Bruce Wayne',
    })
    const ownerUser = await User.findOrFail(await userIdByEmail('bruce.wayne@wayne.example'))
    await createFixtureCompanyForOwner(
      await userIdByEmail('bruce.wayne@wayne.example'),
      'Wayne Enterprises',
      'a-studio'
    )
    const editor = await signUpAndInThroughRoute(client, {
      email: 'clark.kent@wayne.example',
      password,
      name: 'Clark Kent',
    })
    editor.assertStatus(200)
    // The member's own requests keep the session it already holds, so suspension is proved
    // against an open session rather than a fresh sign-in.
    const editorCookie = editor.cookie('adonis-session')!.value as string
    const editorId = await userIdByEmail('clark.kent@wayne.example')
    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId: editorId,
      role: 'editor',
    }).create()
    const editorMember = { companyId: 'a-studio', userId: editorId }
    const suspended = await signedInAs(
      client.visit('api.member_status.update', editorMember),
      ownerUser
    )
      .json({ status: 'suspended' })
      .send()
    suspended.assertStatus(200)
    // Suspension ends the member's sign-in, so the next request is signed out rather than refused.
    const blocked = await withSessionCookie(
      client.visit('api.planning.show', { companyId: 'a-studio' }),
      editorCookie
    ).send()
    blocked.assertStatus(401)
    const restored = await signedInAs(
      client.visit('api.member_status.update', editorMember),
      ownerUser
    )
      .json({ status: 'active' })
      .send()
    restored.assertStatus(200)
    const { cookie: restoredCookie } = await signInThroughRoute(
      client,
      'clark.kent@wayne.example',
      password
    )
    const allowed = await withSessionCookie(
      client.visit('api.planning.show', { companyId: 'a-studio' }),
      restoredCookie
    ).send()
    allowed.assertStatus(200)
  })

  test('an Admin cannot create another company once the first company exists', async ({
    client,
    db: dbAssert,
  }) => {
    await createUser({
      email: 'bruce.wayne@wayne.example',
      password,
      name: 'Bruce Wayne',
    })
    const ownerUser = await User.findOrFail(await userIdByEmail('bruce.wayne@wayne.example'))
    await createFixtureCompanyForOwner(
      await userIdByEmail('bruce.wayne@wayne.example'),
      'Wayne Enterprises',
      'a-studio'
    )
    const admin = await signUpAndInThroughRoute(client, {
      email: 'diana.prince@wayne.example',
      password,
      name: 'Diana Prince',
    })
    admin.assertStatus(200)
    const adminCookie = admin.cookie('adonis-session')!.value as string
    const adminId = await userIdByEmail('diana.prince@wayne.example')
    await MembershipFactory.merge({ scopeId: 'a-studio', userId: adminId, role: 'admin' }).create()
    const available = await withSessionCookie(client.visit('api.session.show'), adminCookie).send()
    available.assertStatus(200)
    const refusedWhileActive = await withSessionCookie(
      client.visit('api.first_company_setup.store'),
      adminCookie
    )
      .json({ name: 'Stark Industries' })
      .send()
    refusedWhileActive.assertStatus(409)
    refusedWhileActive.assertBodyContains({ errors: [{ code: 'E_COMPANY_SETUP_UNAVAILABLE' }] })
    await dbAssert.assertCount('companies', 1)
    await dbAssert.assertHas('companies', { id: 'a-studio' })
    const suspended = await signedInAs(
      client.visit('api.member_status.update', { companyId: 'a-studio', userId: adminId }),
      ownerUser
    )
      .json({ status: 'suspended' })
      .send()
    suspended.assertStatus(200)
    const signedOut = await withSessionCookie(client.visit('api.session.show'), adminCookie).send()
    signedOut.assertStatus(401)
    // Signing in again gives the suspended Admin a session but no way to set up a second company.
    const { cookie: suspendedCookie } = await signInThroughRoute(
      client,
      'diana.prince@wayne.example',
      password
    )
    const refusedWhileSuspended = await withSessionCookie(
      client.visit('api.first_company_setup.store'),
      suspendedCookie
    )
      .json({ name: 'Stark Industries' })
      .send()
    refusedWhileSuspended.assertStatus(409)
    refusedWhileSuspended.assertBodyContains({ errors: [{ code: 'E_COMPANY_SETUP_UNAVAILABLE' }] })
    const refused = await signedInAs(client.visit('api.first_company_setup.store'), ownerUser)
      .json({ name: 'Stark Industries' })
      .send()
    refused.assertStatus(409)
    refused.assertBodyContains({ errors: [{ code: 'E_COMPANY_SETUP_UNAVAILABLE' }] })
    await dbAssert.assertCount('companies', 1)
    await dbAssert.assertHas('companies', { id: 'a-studio' })
  })
})
