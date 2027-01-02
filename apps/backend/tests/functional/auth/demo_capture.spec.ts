import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import type { ApplicationService } from '@adonisjs/core/types'
import db from '@adonisjs/lucid/services/db'
import env from '#start/env'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { createIdentity } from '#tests/helpers/identities'
import { assertSafeFailure, operatorFixture } from '#tests/helpers/operator_command_helpers'
import { CAPTURE_ROWS, DemoCaptureService } from '#services/demo_capture_service'
import { disposableDemo, email, password } from '#tests/helpers/auth/disposable_demo'
import User from '#models/user'

const companyId = 'a-studio'

test.group('disposable demo capture dataset', (group) => {
  group.each.setup(() => freshDatabase())

  /** The number of rows a query matches. */
  const total = async (query: ReturnType<typeof db.from>) => {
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

  test('adds more than a page to every paginated list of the seeded demo, once', async ({
    assert,
    db: dbAssert,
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
        ['batman@example.test', 'r-tyler'],
        ['superman@example.test', 'r-nike'],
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
    await dbAssert.assertEmpty('account_sessions')
    await dbAssert.assertEmpty('email_verification_tokens')
    await dbAssert.assertEmpty('password_reset_tokens')
    await dbAssert.assertCount('account_invitations', CAPTURE_ROWS)
    await db.from('companies').where('id', companyId).where('external_enabled', true).firstOrFail()
    await assert.rejects(() => capture.addCaptureDataset(app), /capture rows already exist/)
  })

  test('anchors both seeded and captured dates to CAPACITYLENS_FIXED_TODAY when set', async ({
    db: dbAssert,
  }) => {
    const previous = env.get('CAPACITYLENS_FIXED_TODAY')
    env.set('CAPACITYLENS_FIXED_TODAY', '2026-06-03')
    try {
      await createIdentity(email, { password })
      await disposableDemo.seedDisposableDemo(app)
      const capture = await app.container.make(DemoCaptureService)
      await capture.addCaptureDataset(app)

      // 2026-06-03's Monday week start is 2026-06-01; captured holidays start 8 weeks later.
      await dbAssert.assertHas('allocations', {
        company_id: companyId,
        id: 'a-tyler-1',
        start_date: '2026-06-01',
      })
      await dbAssert.assertHas('time_off', {
        company_id: companyId,
        id: 'capture-time-off-01',
        start_date: '2026-07-27',
      })
    } finally {
      env.set('CAPACITYLENS_FIXED_TODAY', previous ?? '')
    }
  })

  test('starts the disposable demo on Monday after a Saturday reference date', async ({
    client,
    assert,
    db: dbAssert,
  }) => {
    const previous = env.get('CAPACITYLENS_FIXED_TODAY')
    const previousDemo = env.get('CAPACITYLENS_DEMO')
    env.set('CAPACITYLENS_FIXED_TODAY', '2027-01-02')
    env.set('CAPACITYLENS_DEMO', true)
    try {
      await createIdentity(email, { password })
      await disposableDemo.seedDisposableDemo(app)
      const owner = await User.findByOrFail('email', email)
      await dbAssert.assertHas('allocations', {
        company_id: companyId,
        id: 'a-tyler-1',
        start_date: '2027-01-04',
      })
      const demoRead = await client.visit('api.planning.show', { companyId }).loginAs(owner)
      demoRead.assertStatus(200)
      const demoBody = demoRead.body().data
      assert.equal(demoBody.today, '2027-01-02')
      if (demoBody.content !== 'full') throw new Error('Expected a full demo planning read')
      assert.equal(demoBody.initialScheduleDate, '2027-01-04')

      env.set('CAPACITYLENS_DEMO', false)
      const regularRead = await client.visit('api.planning.show', { companyId }).loginAs(owner)
      regularRead.assertStatus(200)
      assert.notProperty(regularRead.body().data, 'initialScheduleDate')
    } finally {
      env.set('CAPACITYLENS_FIXED_TODAY', previous ?? '')
      env.set('CAPACITYLENS_DEMO', previousDemo ?? false)
    }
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
