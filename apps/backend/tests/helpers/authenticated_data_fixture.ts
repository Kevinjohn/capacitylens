import { MembershipFactory } from '#database/factories/membership_factory'
import { CompanyPlanningRevisionFactory } from '#database/factories/company_planning_revision_factory'
import { ApiClient, type ApiRequest } from '@japa/api-client'
import db from '@adonisjs/lucid/services/db'
import { randomUUID } from 'node:crypto'
import { resetState } from '#tests/helpers/state_fixture'
import { insertProductRows } from '#tests/helpers/product_rows'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { FALLBACK_PRESET_COLOR } from '@capacitylens/shared/lib/color'
import { createIdentity, sessionCookieHeader, signInThroughRoute } from '#tests/helpers/identities'
import User from '#models/user'

const ownerEmail = 'bruce.wayne@wayne.example'

/** Resets Japa's disposable database and seeds an owner user with active company memberships. */
export async function seedDataOwner(seed: boolean | 'single' = true): Promise<User> {
  await resetState(seed)
  const existing = await db.from('users').where('email', ownerEmail).select('id').first()
  const userId = existing
    ? String(existing.id)
    : await createIdentity(ownerEmail, { name: 'Bruce Wayne' })
  const companies = await db.from('companies').select('id')
  for (const company of companies)
    await MembershipFactory.merge({ scopeId: company.id, userId }).create()
  return User.findOrFail(userId)
}

/**
 * Resets Japa's disposable database and signs in an owner with actual company memberships through
 * the sign-in route. Only for specs whose subject is that session (password confirmations,
 * restoration, raw HTTP requests); every other spec uses `seedDataOwner` and `signedInAs`.
 */
export async function resetAuthenticatedData(client: ApiClient, seed: boolean | 'single' = true) {
  await resetState(seed)
  if (!(await db.from('users').where('email', ownerEmail).select('id').first()))
    await createIdentity(ownerEmail, { name: 'Bruce Wayne' })
  const { cookie, cookieHeader, userId } = await signInThroughRoute(client, ownerEmail)
  const companies = await db.from('companies').select('id')
  for (const company of companies)
    await MembershipFactory.merge({ scopeId: company.id, userId }).create()
  return { cookie, cookieHeader, userId }
}

/**
 * Replays a session cookie from a real sign-in, with its current write context. Only for specs
 * whose subject is that one session: sign-out, password changes, password confirmations,
 * restoration and history, which are bound to the session that made them. Every other spec signs
 * in with `signedInAs`.
 */
export function withSessionCookie<T extends ApiRequest>(request: T, cookie: string): T {
  return request
    .setup(async (prepared) => {
      prepared.withCookie('adonis-session', cookie)
      const status = await fetch(new URL('/api/v1/masquerade', prepared.config.baseUrl), {
        headers: {
          'cookie': sessionCookieHeader(cookie),
          'sec-fetch-site': 'same-origin',
        },
      })
      if (!status.ok) throw new Error(`Could not capture masquerade context: ${status.status}`)
      const { data: body } = (await status.json()) as { data: { masqueradeToken?: unknown } }
      if (typeof body.masqueradeToken === 'string' && body.masqueradeToken)
        prepared.header('X-Masquerade-Context', body.masqueradeToken)
    })
    .header('sec-fetch-site', 'same-origin') as T
}

/** Signs `user` in with `loginAs` and applies their current write context to a Japa request. */
export function signedInAs<T extends ApiRequest>(request: T, user: User): T {
  return request
    .loginAs(user)
    .setup(async (prepared) => {
      // The context token is the identity's, so a separate sign-in may read it.
      const status = await new ApiClient(prepared.config.baseUrl)
        .visit('api.masquerade.show')
        .loginAs(user)
        .header('sec-fetch-site', 'same-origin')
      if (status.status() !== 200)
        throw new Error(`Could not capture masquerade context: ${status.status()}`)
      const { data: body } = status.body() as { data: { masqueradeToken?: unknown } }
      if (typeof body.masqueradeToken === 'string' && body.masqueradeToken)
        prepared.header('X-Masquerade-Context', body.masqueradeToken)
    })
    .header('sec-fetch-site', 'same-origin') as T
}

/** Gives a fixture user explicit standing in a company inserted directly by a test. */
export async function grantDataOwner(userId: string, companyId: string) {
  const existing = await db
    .from('memberships')
    .where({ user_id: userId, scope_id: companyId })
    .first()
  if (existing) return
  await MembershipFactory.merge({ scopeId: companyId, userId }).create()
}

/** Inserts one isolated company for an existing native test user without clearing other rows. */
export async function createFixtureCompanyForOwner(
  userId: string,
  name: string,
  id: string = randomUUID()
) {
  const companyName = name.trim()
  if (!companyName) throw new Error('A fixture company requires a name.')
  const now = new Date().toISOString()
  await db.transaction(async (trx) => {
    const user = await trx.from('users').where('id', userId).select('id').first()
    if (!user) throw new Error('A fixture company requires an existing native user.')
    await insertProductRows(
      'companies',
      [
        {
          id,
          name: companyName,
          color: FALLBACK_PRESET_COLOR,
          schedulingMode: 'days',
          inlineActivityCreateEnabled: false,
          createdAt: now,
          updatedAt: now,
        },
      ],
      trx
    )
    await insertProductRows('clients', [buildInternalClient(id, now)], trx)
    await MembershipFactory.client(trx).merge({ scopeId: id, userId }).create()
    await CompanyPlanningRevisionFactory.client(trx).merge({ companyId: id }).create()
  })
  return id
}
