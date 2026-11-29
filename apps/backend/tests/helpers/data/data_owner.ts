import db from '@adonisjs/lucid/services/db'
import type { Role } from '@capacitylens/shared/domain/access'

/** Every company role, from most to least access. */
export const roles: Role[] = ['owner', 'admin', 'editor', 'viewer']

/** Marks a request as coming from the app's own origin. */
export const trusted = <T extends { header(name: string, value: string): T }>(request: T) =>
  request.header('sec-fetch-site', 'same-origin')

/** Archives one a-studio resource so that only an Owner or Admin export carries it. */
export async function archiveResource() {
  const candidate = await db.from('resources').where('company_id', 'a-studio').first()
  await db
    .from('resources')
    .where('id', candidate.id)
    .update({ archived_at: new Date().toISOString() })
  return String(candidate.id)
}

/** Gives `userId` the role `role` in a company. */
export async function setRole(userId: string, role: Role, companyId = 'a-studio') {
  await db.from('memberships').where({ user_id: userId, scope_id: companyId }).update({ role })
}
