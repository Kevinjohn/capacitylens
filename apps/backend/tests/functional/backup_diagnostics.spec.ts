import loggerConfig from '#config/logger'
import { test } from '@japa/runner'
import { freshDatabase } from '#tests/helpers/fresh_database'
import db from '@adonisjs/lucid/services/db'
import env from '#start/env'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { seedDataOwner, signedInAs } from '#tests/helpers/authenticated_data_fixture'
import { signInThroughRoute } from '#tests/helpers/identities'
import { BackupArchive } from '@kevinjohn/adonisjs-sqlite-backup'
import type User from '#models/user'
import { SchemaIntegrityService } from '#services/schema_integrity_service'
import { DatabaseReadinessCheck } from '#services/health/database_readiness_check'
import SchemaDriftException from '#exceptions/schema_drift_exception'
import { errorBody } from '#tests/helpers/http_errors'
import { recordChildWarnings, recordRootLogger } from '#tests/helpers/data/log_capture'

const schemaIntegrity = new SchemaIntegrityService()

test.group('backup diagnostics', (group) => {
  group.setup(() => freshDatabase())
  let owner: User
  group.each.setup(async () => {
    owner = await seedDataOwner()
  })

  test('diagnostics refuse anonymous callers and members below Admin', async ({
    client,
    assert,
  }) => {
    const anonymous = await client.visit('api.diagnostics.show')
    assert.equal(anonymous.status(), 401)
    await db.from('memberships').update({ role: 'editor' })
    const editor = await signedInAs(client.visit('api.diagnostics.show'), owner)
    assert.equal(editor.status(), 403)
    assert.deepEqual(
      editor.body(),
      errorBody('E_FORBIDDEN', 'Diagnostics are limited to Owners and Admins.')
    )
  })

  test('readiness reports database health without a backup latch', async ({ client, assert }) => {
    const response = await client.visit('health.ready')
    assert.equal(response.status(), 200)
    assert.isTrue(
      response
        .body()
        .checks.some((check: { name: string }) => check.name === 'Database health check (sqlite)')
    )
    assert.equal(
      response.body().checks.some((check: { name: string }) => check.name === 'Backups'),
      false
    )
  })

  test('probes read, refresh and write no session, with or without its cookie', async ({
    client,
    assert,
    cleanup,
  }) => {
    const { cookieHeader } = await signInThroughRoute(client, owner.email!)
    const queries: string[] = []
    const record = (query: { sql: string }) => queries.push(query.sql)
    const knex = db.connection().getWriteClient()
    knex.on('query', record)
    cleanup(() => {
      knex.off('query', record)
    })
    const origin = `http://127.0.0.1:${env.get('PORT')}`
    for (const [path, expected] of [
      ['/health/live', []],
      ['/health/ready', ['select 1']],
    ] as const) {
      for (const method of ['GET', 'HEAD']) {
        for (const headers of [{}, { cookie: cookieHeader }]) {
          const probe = `${method} ${path} ${Object.keys(headers).join()}`
          queries.length = 0
          const response = await fetch(`${origin}${path}`, { method, headers })
          const body = await response.text()
          assert.equal(response.status, 200, probe)
          assert.equal(body === '', method === 'HEAD', probe)
          assert.deepEqual(queries, [...expected], probe)
          assert.deepEqual(response.headers.getSetCookie(), [], probe)
          assert.isNotEmpty(response.headers.get('x-request-id'), probe)
          assert.equal(response.headers.get('x-frame-options'), 'DENY', probe)
          assert.equal(response.headers.get('cache-control'), 'no-store', probe)
        }
      }
    }
    queries.length = 0
    const me = await fetch(`${origin}/api/v1/auth/me`, { headers: { cookie: cookieHeader } })
    assert.equal(me.status, 200)
    assert.isTrue(queries.some((sql) => sql.includes('`adonis_sessions`')))
  })

  test('a lost database connection fails readiness but not liveness', async ({
    client,
    assert,
    cleanup,
  }) => {
    recordRootLogger(cleanup, ['error'])
    const driver = db.connection().getWriteClient().client
    const acquireConnection = driver.acquireConnection
    cleanup(() => {
      driver.acquireConnection = acquireConnection
    })
    driver.acquireConnection = () => Promise.reject(new Error('PRIVATE_DATABASE_PATH_TOKEN'))
    const live = await client.visit('health.live')
    assert.equal(live.status(), 200)
    assert.deepEqual(live.body(), { ok: true })
    const ready = await client.visit('health.ready')
    assert.equal(ready.status(), 503)
    assert.isFalse(ready.body().isHealthy)
    assert.equal(ready.body().checks[0].message, 'Database readiness check failed')
    assert.notInclude(JSON.stringify(ready.body()), 'PRIVATE_DATABASE_PATH_TOKEN')
  })

  test('a database boot did not check is not ready', async ({ assert, cleanup }) => {
    const calls = recordRootLogger(cleanup, ['error'])
    const check = new DatabaseReadinessCheck({
      readSchemaIntegrity: () => ({ kind: 'unchecked' }),
    } as unknown as SchemaIntegrityService)
    const result = await check.run()
    assert.equal(result.status, 'error')
    assert.equal(result.message, 'Database readiness check failed')
    assert.equal(
      (calls[0]!.args[0] as { reason: string }).reason,
      'Database schema drift: the migration record was not checked at start-up'
    )
  })

  test('readiness fails safely when a shipped migration is unrecorded', async ({
    client,
    assert,
    cleanup,
  }) => {
    const record = await db.from('adonis_schema').orderBy('id').firstOrFail()
    await db.from('adonis_schema').where('id', record!.id).delete()
    let restored = false
    const restoreSchema = async () => {
      if (restored) return
      restored = true
      await db.table('adonis_schema').insert(record!)
      await schemaIntegrity.rememberSchemaIntegrity()
    }
    cleanup(restoreSchema)
    // Readiness reports what boot recorded; re-running the check stands in for a restart.
    await assert.rejects(() => schemaIntegrity.rememberSchemaIntegrity())
    const calls = recordRootLogger(cleanup, ['error'])
    const response = await client.visit('health.ready')
    assert.lengthOf(calls, 1)
    const [fields, message] = calls[0]!.args as [{ err: unknown; reason: string }, string]
    assert.equal(message, 'Database readiness check failed')
    assert.instanceOf(fields.err, SchemaDriftException)
    assert.equal(
      fields.reason,
      `Database schema drift: shipped migrations are not recorded (${String(record!.name)})`
    )
    assert.equal(response.status(), 503)
    assert.isFalse(response.body().isHealthy)
    const check = response
      .body()
      .checks.find((item: { name: string }) => item.name === 'Database health check (sqlite)')
    assert.equal(check!.status, 'error')
    assert.equal(check!.message, 'Database readiness check failed')
    assert.notInclude(JSON.stringify(response.body()), 'database/migrations/')
    assert.notInclude(JSON.stringify(response.body()), 'adonis_schema')
    await restoreSchema()
    const healthy = await client.visit('health.ready')
    assert.equal(healthy.status(), 200)
  })

  test('a readiness failure other than schema drift logs no reason', async ({
    assert,
    cleanup,
  }) => {
    const calls = recordRootLogger(cleanup, ['error'])
    for (const failure of [
      new Error('Database schema drift: a private detail'),
      new SchemaDriftException('the migration record is missing'),
    ]) {
      const check = new DatabaseReadinessCheck({
        readSchemaIntegrity: () => ({ kind: 'drift', error: failure }),
      } as unknown as SchemaIntegrityService)
      const result = await check.run()
      assert.equal(result.status, 'error')
      assert.equal(result.message, 'Database readiness check failed')
    }
    assert.lengthOf(calls, 2)
    assert.notProperty(calls[0]!.args[0], 'reason')
    assert.equal(
      (calls[1]!.args[0] as { reason: string }).reason,
      'Database schema drift: the migration record is missing'
    )
  })

  test('diagnostics reports the last applied migration and no snapshot when none exists', async ({
    client,
    assert,
  }) => {
    const response = await signedInAs(client.visit('api.diagnostics.show'), owner)
    const latest = await db.from('adonis_schema').select('name').orderBy('id', 'desc').first()
    assert.equal(response.status(), 200)
    assert.deepEqual(response.body().data, {
      server: {
        connectivity: 'ok',
        database: { status: 'ok' },
        schema: { migration: latest!.name },
        backup: { newestBackupAt: null },
      },
    })
  })

  test('an unreadable backup directory does not erase verified database diagnostics', async ({
    client,
    assert,
    cleanup,
  }) => {
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-diagnostics-'))
    const original = env.get('CAPACITYLENS_BACKUP_DIR')
    const warnings = recordChildWarnings(cleanup)
    cleanup(() => {
      env.set('CAPACITYLENS_BACKUP_DIR', original ?? '')
      rmSync(root, { recursive: true, force: true })
    })
    env.set('CAPACITYLENS_BACKUP_DIR', join(root, 'PRIVATE_BACKUP_TOKEN'))
    const latest = await db.from('adonis_schema').select('name').orderBy('id', 'desc').first()
    const response = await signedInAs(client.visit('api.diagnostics.show'), owner)
    assert.equal(response.status(), 200)
    assert.deepEqual(warnings, [['Diagnostics could not inspect completed backups']])
    const output = JSON.stringify(warnings)
    assert.notInclude(output, root)
    assert.notInclude(output, 'ENOENT')
    assert.notInclude(output, 'PRIVATE_BACKUP_TOKEN')
    assert.deepEqual(response.body().data, {
      server: {
        connectivity: 'ok',
        database: { status: 'ok' },
        schema: { migration: latest!.name },
        backup: { newestBackupAt: null },
      },
    })
  })

  test('database inspection warnings omit private failures and preserve unavailable diagnostics', async ({
    client,
    assert,
    cleanup,
    swap,
  }) => {
    const warnings = recordChildWarnings(cleanup)
    // The migration record read fails with a message that carries a private database path.
    class UnreadableSchemaRecord extends SchemaIntegrityService {
      override async assertSchemaIntegrity(): Promise<void> {
        throw new Error('PRIVATE_DATABASE_PATH_TOKEN')
      }
    }
    swap(SchemaIntegrityService, new UnreadableSchemaRecord())
    const response = await signedInAs(client.visit('api.diagnostics.show'), owner)
    assert.equal(response.status(), 503)
    assert.deepEqual(response.body(), {
      server: {
        connectivity: 'ok',
        database: { status: 'unavailable' },
        schema: { migration: null },
        backup: { newestBackupAt: null },
      },
    })
    assert.lengthOf(warnings, 1)
    const [fields, message] = warnings[0] as [{ err: unknown }, string]
    assert.equal(message, 'Diagnostics could not read database state')
    const logged = loggerConfig.loggers.app.serializers!.err!(fields.err)
    assert.deepEqual(logged, { category: 'unexpected', errorName: 'Error' })
    assert.notInclude(JSON.stringify(logged), 'PRIVATE_DATABASE_PATH_TOKEN')
    assert.notInclude(JSON.stringify(response.body()), 'PRIVATE_DATABASE_PATH_TOKEN')
  })

  test('diagnostics uses the maximum READY manifest time despite name order and file mtime', async ({
    client,
    assert,
  }) => {
    const dir = mkdtempSync(join(tmpdir(), 'capacitylens-diagnostics-'))
    const original = env.get('CAPACITYLENS_BACKUP_DIR')
    try {
      const connection = db.getRawConnection(db.primaryConnectionName)!.config
      const livePath = (connection.connection as { filename: string }).filename
      const archive = new BackupArchive(dir)
      const older = await archive.create({
        livePath,
        now: () => Date.UTC(2026, 9, 21, 23),
      })
      const newer = await archive.create({
        livePath,
        now: () => Date.UTC(2026, 9, 21, 22),
      })
      utimesSync(older.path, new Date('2020-01-01'), new Date('2020-01-01'))
      utimesSync(newer.path, new Date('2030-01-01'), new Date('2030-01-01'))
      env.set('CAPACITYLENS_BACKUP_DIR', dir)
      const response = await signedInAs(client.visit('api.diagnostics.show'), owner)
      assert.equal(response.status(), 200)
      assert.containsSubset(response.body().data, {
        server: { backup: { newestBackupAt: '2026-10-21T23:00:00.000Z' } },
      })
    } finally {
      env.set('CAPACITYLENS_BACKUP_DIR', original ?? '')
      rmSync(dir, { recursive: true, force: true })
    }
  })
  test('diagnostics does not report an unfinished bundle', async ({ client, assert }) => {
    const dir = mkdtempSync(join(tmpdir(), 'capacitylens-diagnostics-'))
    const original = env.get('CAPACITYLENS_BACKUP_DIR')
    try {
      const partial = join(dir, 'bak-utc-20990101-000000-000')
      mkdirSync(partial)
      writeFileSync(join(partial, 'db.sqlite'), 'unfinished')
      env.set('CAPACITYLENS_BACKUP_DIR', dir)
      const response = await signedInAs(client.visit('api.diagnostics.show'), owner)
      assert.equal(response.status(), 200)
      assert.containsSubset(response.body().data, {
        server: { backup: { newestBackupAt: null } },
      })
    } finally {
      env.set('CAPACITYLENS_BACKUP_DIR', original ?? '')
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
