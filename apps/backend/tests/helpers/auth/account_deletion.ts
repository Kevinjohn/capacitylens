import { MemberResourceFactory } from '#database/factories/member_resource_factory'
import { MembershipFactory } from '#database/factories/membership_factory'
import type { ApiClient } from '@japa/api-client'
import db from '@adonisjs/lucid/services/db'
import {
  withSessionCookie,
  createFixtureCompanyForOwner,
} from '#tests/helpers/authenticated_data_fixture'
import { createIdentity } from '#tests/helpers/identities'

export const companyId = 'a-studio'
export const owner = { email: 'bruce.wayne@wayne.example', password: 'batman-secret-2026' }
export const editor = { email: 'dick.grayson@wayne.example', password: 'nightwing-secret-2026' }

export const deleteAccount = (client: ApiClient, cookie: string, currentPassword: string) =>
  withSessionCookie(client.visit('api.account.destroy'), cookie).json({ currentPassword }).send()
export const companies = (client: ApiClient, cookie: string) =>
  withSessionCookie(client.visit('api.companies.index'), cookie).send()

export async function company() {
  const ownerId = await createIdentity(owner.email, {
    name: 'Bruce Wayne',
    password: owner.password,
  })
  await createFixtureCompanyForOwner(ownerId, 'Wayne Enterprises', companyId)
  return ownerId
}

export async function editorMember() {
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

export async function rowsFor(userId: string) {
  return {
    users: await db.from('users').where('id', userId),
    memberships: await db.from('memberships').where('user_id', userId),
    links: await db.from('account_member_resources').where('user_id', userId),
    admissions: await db.from('account_admissions').where('user_id', userId),
    sessions: await db.from('account_sessions').where('user_id', userId),
  }
}
