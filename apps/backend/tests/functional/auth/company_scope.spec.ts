import { MembershipFactory } from '#database/factories/membership_factory'
import { test } from '@japa/runner'
import router from '@adonisjs/core/services/router'
import db from '@adonisjs/lucid/services/db'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { resetState } from '#tests/helpers/state_fixture'
import User from '#models/user'
import { createFixtureCompanyForOwner } from '#tests/helpers/authenticated_data_fixture'
import { signUpAndIn } from '#tests/helpers/identities'

test.group('company scope middleware', (group) => {
  const password = 'batman-secret-2026'

  /** Signs in an Owner of `a-studio` and a second admitted person, returning the second's session. */
  async function outsider(client: any) {
    const owner = await signUpAndIn(client, {
      email: 'bruce.wayne@wayne.example',
      password,
      name: 'Bruce Wayne',
    })
    owner.assertStatus(200)
    const ownerId = String((owner.body().data as { user: { id: string } }).user.id)
    await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', 'a-studio')
    const other = await signUpAndIn(client, {
      email: 'selina.kyle@gotham.example',
      password,
      name: 'Selina Kyle',
    })
    other.assertStatus(200)
    const userId = String((other.body().data as { user: { id: string } }).user.id)
    return { user: await User.findOrFail(userId), userId }
  }

  async function refusals(client: any, user: User) {
    const status = await client.visit('api.masquerade.show').loginAs(user).send()
    status.assertStatus(200)
    const company = await client
      .visit('api.getting_started.update', { companyId: 'a-studio' })
      .header('sec-fetch-site', 'same-origin')
      .header(
        'X-Masquerade-Context',
        (status.body().data as { masqueradeToken: string }).masqueradeToken
      )
      .loginAs(user)
      .json({ dismissed: true })
      .send()
    const planning = await client
      .visit('api.planning.show', { companyId: 'a-studio' })
      .loginAs(user)
      .send()
    return { company, planning }
  }

  group.setup(() => freshDatabase())
  group.each.setup(async () => {
    await resetState(false)
    await db.from('account_admissions').delete()
    await db.from('adonis_sessions').delete()
    await db.from('memberships').delete()
    await db.from('users').delete()
  })

  test('refuses a non-member and a suspended member with the route’s usual refusal', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const { user, userId } = await outsider(client)
    const expectRefused = async () => {
      const { company, planning } = await refusals(client, user)
      company.assertStatus(403)
      assert.deepEqual(company.body(), {
        errors: [{ code: 'E_IDENTITY_AUTHORIZATION_DENIED', message: 'Forbidden.' }],
      })
      planning.assertStatus(403)
      assert.deepEqual(planning.body(), {
        errors: [
          { code: 'E_ACCOUNT_MEMBERSHIP_LOST', message: 'Company membership is unavailable.' },
        ],
      })
    }
    await expectRefused()

    await MembershipFactory.merge({
      scopeId: 'a-studio',
      userId,
      role: 'admin',
      status: 'suspended',
    }).create()
    await expectRefused()
    await dbAssert.assertMissing('company_getting_started_dismissals', { company_id: 'a-studio' })
  })

  test('every route with a company id in its path carries the company scope', ({ assert }) => {
    const unscoped = Object.values(router.toJSON())
      .flat()
      .filter((route) => route.pattern.includes(':companyId'))
      .filter(
        (route) =>
          ![...route.middleware.all()].some(
            (entry) => typeof entry === 'object' && 'name' in entry && entry.name === 'companyScope'
          )
      )
      .map((route) => `${route.methods.join(',')} ${route.pattern}`)
    assert.deepEqual(unscoped, [])
  })
})
