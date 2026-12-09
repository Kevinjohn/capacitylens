import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import type { ApplicationService } from '@adonisjs/core/types'
import db from '@adonisjs/lucid/services/db'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { createIdentity } from '#tests/helpers/identities'
import { assertSafeFailure, operatorFixture } from '#tests/helpers/operator_command_helpers'
import { CAPTURE_ROWS, DemoCaptureService } from '#services/demo_capture_service'
import { disposableDemo, email, password } from '#tests/helpers/auth/disposable_demo'

const companyId = 'a-studio'

/** The number of rows a query matches. */
async function total(query: ReturnType<typeof db.from>) {
  const [row] = await query.count('* as total')
  return Number(row.total)
}

/** Rows of one company's list section, active or archived, counted as the screens list them. */
const rows = (table: string, where: Record<string, unknown>, archived: boolean | null = false) =>
  total(
    db
      .from(table)
      .where({ company_id: companyId, ...where })
      .if(archived === true, (query) => query.whereNotNull('archived_at'))
      .if(archived === false, (query) => query.whereNull('archived_at'))
  )

test.group('disposable demo capture dataset', (group) => {
  group.each.setup(() => freshDatabase())

  test('adds more than a page to every paginated list of the seeded demo, once', async ({
    assert,
  }) => {
    const capture = await app.container.make(DemoCaptureService)
    await assert.rejects(() => capture.addCaptureDataset(app), /demo seed is missing/)
    await assert.rejects(
      () => capture.addCaptureDataset({ inProduction: true } as ApplicationService),
      /forbidden in production/
    )
    await createIdentity(email, { password })
    await disposableDemo.seedDisposableDemo(app)
    await capture.addCaptureDataset(app)

    const sections = {
      'clients': await rows('clients', { builtin: null }),
      'archived clients': await rows('clients', {}, true),
      'projects': await rows('projects', {}),
      'archived projects': await rows('projects', {}, true),
      'internal activities': await rows('activities', { kind: 'internal' }),
      'archived activities': await rows('activities', {}, true),
      'disciplines': await rows('disciplines', {}, null),
      'time off': await rows('time_off', {}, null),
      'external resources': await rows('resources', { kind: 'external' }),
      'archived studio people': await rows(
        'resources',
        { kind: 'person', engagement: 'studio' },
        true
      ),
      'active members': await total(
        db.from('memberships').where({ scope_id: companyId, status: 'active' })
      ),
      'open invitations': await total(db.from('account_invitations').where('scope', companyId)),
      'pending admission requests': await total(
        db.from('account_admissions').whereNotNull('requested_at').whereNull('approval_status')
      ),
    }
    for (const [section, count] of Object.entries(sections)) {
      assert.isAtLeast(count, CAPTURE_ROWS, section)
    }
    const roles = await db
      .from('memberships')
      .where('scope_id', companyId)
      .whereNot('role', 'owner')
      .distinct('role')
      .orderBy('role')
    assert.deepEqual(
      roles.map((row) => row.role),
      ['admin', 'editor', 'viewer']
    )
    // Every member joined through an accepted invitation and was admitted.
    const members = await db
      .from('memberships')
      .join('users', 'users.id', 'memberships.user_id')
      .join('account_admissions', 'account_admissions.user_id', 'memberships.user_id')
      .where({
        'memberships.scope_id': companyId,
        'memberships.status': 'active',
        'account_admissions.approval_status': 'approved',
      })
      .whereNot('memberships.role', 'owner')
      .whereNotNull('account_admissions.invitation_id')
      .select('users.email')
    assert.isAtLeast(members.length, CAPTURE_ROWS)
    const links = await db
      .from('account_member_resources')
      .join('users', 'users.id', 'account_member_resources.user_id')
      .join('memberships', 'memberships.user_id', 'account_member_resources.user_id')
      .where({
        'account_member_resources.company_id': companyId,
        'memberships.scope_id': companyId,
      })
      .select('users.email', 'account_member_resources.resource_id', 'memberships.role')
    assert.isAtLeast(links.length, 5)
    assert.includeDeepMembers(
      links.map(({ email: address, resource_id: resourceId }) => [address, resourceId]),
      [
        ['batman@fakedomain.com', 'r-tyler'],
        ['superman@fakedomain.com', 'r-nike'],
      ]
    )
    assert.include(
      links.map((link) => link.role),
      'admin'
    )
    assert.isAbove(members.length, links.length, 'unlinked members remain')
    // Requesters have an account and a pending request, but no company.
    const requesters = await db
      .from('account_admissions')
      .whereNotNull('requested_at')
      .whereNull('approval_status')
      .whereNotExists((query) =>
        query.from('memberships').whereColumn('memberships.user_id', 'account_admissions.user_id')
      )
    assert.isAtLeast(requesters.length, CAPTURE_ROWS)
    // No sign-in, activation link or member invitation is left behind; only the open invitations.
    assert.lengthOf(await db.from('account_sessions').select('id'), 0)
    assert.lengthOf(await db.from('email_verification_tokens').select('id'), 0)
    assert.lengthOf(await db.from('password_reset_tokens').select('id'), 0)
    assert.lengthOf(await db.from('account_invitations').select('id'), CAPTURE_ROWS)
    await db.from('companies').where('id', companyId).where('external_enabled', true).firstOrFail()
    await assert.rejects(() => capture.addCaptureDataset(app), /capture rows already exist/)
  })

  test('the command refuses a database the demo launcher did not create', ({ assert, test: t }) => {
    t.timeout(90000)
    const f = operatorFixture()
    try {
      assert.equal(f.command(['app:upgrade']).status, 0)
      assertSafeFailure(
        assert,
        f.command(['demo:capture'], { NODE_ENV: 'development' }),
        /not disposable demo storage/
      )
      const database = f.inspect()
      try {
        for (const table of ['users', 'companies', 'clients'])
          assert.lengthOf(database.prepare(`SELECT 1 FROM ${table}`).all(), 0, table)
      } finally {
        database.close()
      }
    } finally {
      f.cleanup()
    }
  })
})
