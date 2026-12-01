import { mock } from 'node:test'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import type { ApplicationService } from '@adonisjs/core/types'
import db from '@adonisjs/lucid/services/db'
import env from '#start/env'
import { setSecretSetting } from '#tests/helpers/secret_settings'
import { readState } from '#tests/helpers/state_fixture'
import { seedForCurrentWeek } from '@capacitylens/shared/data/seed'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { createIdentity, signInThroughRoute } from '#tests/helpers/identities'
import { assertSafeFailure, operatorFixture } from '#tests/helpers/operator_command_helpers'
import { DisposableDemoService } from '#services/disposable_demo_service'
import { InstallationCompanyService } from '#services/installation_company_service'
import { disposableDemo, email, password } from '#tests/helpers/auth/disposable_demo'

test.group('disposable development demo', (group) => {
  group.each.setup(() => freshDatabase())

  test('preparation and seed refuse production before reading or writing storage', async ({
    assert,
  }) => {
    const production = { inProduction: true } as ApplicationService
    await assert.rejects(
      () => disposableDemo.prepareDisposableDemo(production),
      /forbidden in production/
    )
    await assert.rejects(
      () => disposableDemo.seedDisposableDemo(production),
      /forbidden in production/
    )
    assert.lengthOf(await db.from('users'), 0)
    assert.lengthOf(await db.from('companies'), 0)
  })

  test('seed requires the admitted development identity and never adopts another identity', async ({
    assert,
  }) => {
    await assert.rejects(() => disposableDemo.seedDisposableDemo(app), /administrator is missing/)
    await createIdentity('owner@example.test')
    await assert.rejects(() => disposableDemo.seedDisposableDemo(app), /administrator is missing/)
    await createIdentity(email, { password, admitted: false })
    await assert.rejects(
      () => disposableDemo.seedDisposableDemo(app),
      /administrator is not admitted/
    )
    assert.lengthOf(await db.from('companies'), 0)
    assert.lengthOf(await db.from('memberships'), 0)
  })

  test('explicit preparation creates an admitted identity without a company; seed grants one Owner graph exactly once', async ({
    assert,
    client,
    cleanup,
  }) => {
    // The service and the assertions both shift the seed onto the current week; a pinned clock keeps
    // them on the same week when the run crosses a week-start midnight.
    mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-06-03T12:00:00.000Z') })
    cleanup(() => mock.timers.reset())
    const originalCreate = env.get('CAPACITYLENS_CREATE_ADMIN_ADMIN')
    const originalPassword = env.get('CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD')
    try {
      env.set('CAPACITYLENS_CREATE_ADMIN_ADMIN', true)
      setSecretSetting('CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD', password)
      await disposableDemo.prepareDisposableDemo(app)
    } finally {
      env.set('CAPACITYLENS_CREATE_ADMIN_ADMIN', originalCreate ?? false)
      setSecretSetting('CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD', originalPassword?.release())
    }
    const owner = await db.from('users').where('email', email).firstOrFail()
    assert.lengthOf(await db.from('companies'), 0)
    assert.lengthOf(await db.from('memberships'), 0)
    await disposableDemo.seedDisposableDemo(app)
    const companies = await db.from('companies')
    assert.deepEqual(
      companies.map((row) => row.id),
      ['a-studio']
    )
    const graph = await readState('a-studio', true)
    assert.deepEqual(
      graph.companies,
      seedForCurrentWeek().companies.filter((row) => row.id === 'a-studio')
    )
    assert.deepEqual(graph.companies[0]!.workingDays, [1, 2, 3, 4, 5])
    const membership = await db.from('memberships').firstOrFail()
    assert.equal(membership.scope_id, 'a-studio')
    assert.equal(membership.user_id, owner.id)
    assert.equal(membership.role, 'owner')
    assert.equal(membership.status, 'active')
    const revision = await db.from('company_planning_revisions').firstOrFail()
    assert.equal(revision.revision, 1)
    const audit = await db.from('audit_entries').firstOrFail()
    assert.equal(audit.operation, 'company.initialized')
    assert.equal(audit.actor_id, owner.id)
    assert.lengthOf(
      await db.from('clients').where('company_id', 'a-studio').where('builtin', true),
      1
    )
    const allocations = await db.from('allocations').orderBy('id')
    assert.deepEqual(
      allocations.map((row) => [row.id, row.start_date, row.end_date]),
      seedForCurrentWeek()
        .allocations.filter((row) => row.companyId === 'a-studio')
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((row) => [row.id, row.startDate, row.endDate])
    )
    await assert.rejects(() => disposableDemo.seedDisposableDemo(app), /companies already exist/)
    await assert.rejects(() => disposableDemo.prepareDisposableDemo(app), /companies already exist/)
    assert.lengthOf(await db.from('memberships'), 1)
    const session = await signInThroughRoute(client, email, password)
    const directory = await client
      .visit('api.companies.index')
      .header('cookie', session.cookieHeader)
      .send()
    directory.assertStatus(200)
    assert.equal(directory.body().data[0].role, 'owner')
  })

  test('existing membership independently refuses preparation and seed', async ({
    assert,
    swap,
  }) => {
    const owner = await createIdentity(email, { password })
    await disposableDemo.seedDisposableDemo(app)
    // Keep a membership while making the company existence probe report empty. This stages the
    // independent membership check without manufacturing an invalid persisted foreign key.
    class EmptyCompanyProbe extends InstallationCompanyService {
      override async hasNoCompany() {
        return true
      }
    }
    swap(InstallationCompanyService, new EmptyCompanyProbe())
    const demo = await app.container.make(DisposableDemoService)
    await assert.rejects(() => demo.prepareDisposableDemo(app), /memberships already exist/)
    await assert.rejects(() => demo.seedDisposableDemo(app), /memberships already exist/)
    const membership = await db.from('memberships').firstOrFail()
    assert.equal(membership.user_id, owner)
  })

  test('access failure rolls back demo rows, membership and revision together', async ({
    assert,
  }) => {
    await createIdentity(email, { password })
    await db.rawQuery(
      "CREATE TRIGGER reject_demo_audit BEFORE INSERT ON audit_entries BEGIN SELECT RAISE(ABORT, 'staged audit failure'); END"
    )
    try {
      await assert.rejects(() => disposableDemo.seedDisposableDemo(app), /staged audit failure/)
      for (const table of [
        'companies',
        'clients',
        'allocations',
        'memberships',
        'company_planning_revisions',
        'audit_entries',
      ])
        assert.lengthOf(await db.from(table), 0, table)
    } finally {
      await db.rawQuery('DROP TRIGGER reject_demo_audit')
    }
  })

  test('only the launcher’s per-run storage counts as disposable', ({ assert }) => {
    const original = env.get('CAPACITYLENS_DB')!
    try {
      env.set('CAPACITYLENS_DB', app.tmpPath('demo-l0-Ab12cD', '.demo.db'))
      assert.doesNotThrow(() => disposableDemo.assertDisposableDemoDatabase(app))
      for (const path of [
        app.tmpPath('db.sqlite3'),
        app.tmpPath('.demo.db'),
        app.tmpPath('other', '.demo.db'),
        app.tmpPath('demo-l0-Ab12cD', 'db.sqlite3'),
        '/tmp/demo-l0-Ab12cD/.demo.db',
      ]) {
        env.set('CAPACITYLENS_DB', path)
        assert.throws(
          () => disposableDemo.assertDisposableDemoDatabase(app),
          /not disposable demo storage/
        )
      }
    } finally {
      env.set('CAPACITYLENS_DB', original)
    }
  })

  test('demo commands refuse a database the demo launcher did not create', ({
    assert,
    test: t,
  }) => {
    t.timeout(90000)
    const f = operatorFixture()
    try {
      assert.equal(f.command(['app:upgrade']).status, 0)
      for (const command of ['demo:prepare', 'demo:seed']) {
        const result = f.command([command], {
          NODE_ENV: 'development',
          CAPACITYLENS_CREATE_ADMIN_ADMIN: '1',
          CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD: password,
        })
        assertSafeFailure(assert, result, /not disposable demo storage/)
      }
      const database = f.inspect()
      try {
        for (const table of ['users', 'companies', 'memberships'])
          assert.lengthOf(database.prepare(`SELECT 1 FROM ${table}`).all(), 0, table)
      } finally {
        database.close()
      }
    } finally {
      f.cleanup()
    }
  })
})
