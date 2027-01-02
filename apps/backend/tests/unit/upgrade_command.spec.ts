import { test } from '@japa/runner'
import type { Assert } from '@japa/assert'
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { mkdtemp, realpath, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// @ts-expect-error better-sqlite3 does not publish declarations
import Database from 'better-sqlite3'
import { BackupArchive } from '@kevinjohn/adonisjs-sqlite-backup'
import { assertSafeFailure, scratchBackendFilter } from '#tests/helpers/operator_command_helpers'
import { spawnSync } from 'node:child_process'

test.group('upgrade command', () => {
  const appRoot = process.cwd()
  /** How many migrations this build ships; a scratch app adds its own after them. */
  const shipped = readdirSync(join(appRoot, 'database/migrations')).filter((name) =>
    name.endsWith('.ts')
  ).length

  function runSubprocess(root: string, databasePath: string, args: string[], backupDir?: string) {
    const web = args.includes('bin/server.ts')
    const child = spawnSync(process.execPath, args, {
      cwd: root,
      encoding: 'utf8',
      timeout: web ? 8_000 : 25_000,
      env: {
        ...process.env,
        CAPACITYLENS_DB: databasePath,
        CAPACITYLENS_BACKUP_DIR: backupDir ?? '',
        APP_KEY: 'capacitylens-test-key-0123456789abcdef',
        APP_URL: 'http://127.0.0.1',
        HOST: '127.0.0.1',
        PORT: '0',
        LOG_LEVEL: 'info',
        NODE_ENV: web ? 'production' : 'test',
        CAPACITYLENS_ALLOW_RESET: 'false',
        CAPACITYLENS_CREATE_ADMIN_ADMIN: 'false',
        CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD: '',
        CAPACITYLENS_PUBLIC_URL: 'https://127.0.0.1',
        CAPACITYLENS_CORS_ORIGIN: '',
      },
    })
    if (child.error) throw child.error
    return {
      status: child.status,
      stderr: child.stderr,
      output: `${child.stdout}\n${child.stderr}`,
    }
  }

  const ace = (root: string, databasePath: string, name: string, backupDir?: string) =>
    runSubprocess(root, databasePath, ['ace.js', name], backupDir)

  /** Boots the production web entry, which must refuse the database and exit by itself. */
  function assertServerRefuses(assert: Assert, root: string, databasePath: string, reason: RegExp) {
    const server = runSubprocess(root, databasePath, [
      '--import=@poppinss/ts-exec',
      'bin/server.ts',
    ])
    assert.equal(server.status, 1, server.output)
    assert.match(server.output, reason)
    assert.match(server.output, /Check that CAPACITYLENS_DB names the intended database/)
    assert.match(server.output, /node ace\.js app:upgrade/)
    assert.notMatch(server.output, /started HTTP server/)
  }

  function journal(databasePath: string) {
    const database = new Database(databasePath, { readonly: true, fileMustExist: true })
    try {
      return database.prepare('SELECT name FROM adonis_schema ORDER BY id').all() as Array<{
        name: string
      }>
    } finally {
      database.close()
    }
  }

  function tables(databasePath: string) {
    const database = new Database(databasePath, { readonly: true, fileMustExist: true })
    try {
      return (
        database.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{
          name: string
        }>
      ).map(({ name }) => name)
    } finally {
      database.close()
    }
  }

  /** Copy the backend so a test can add pending migrations after the baseline. */
  function scratchApp(root: string, migrations: Record<string, string>) {
    const scratch = join(root, 'backend')
    cpSync(appRoot, scratch, { recursive: true, filter: scratchBackendFilter })
    symlinkSync(join(appRoot, 'node_modules'), join(scratch, 'node_modules'), 'dir')
    for (const [name, source] of Object.entries(migrations))
      writeFileSync(join(scratch, `database/migrations/${name}.ts`), source)
    return scratch
  }

  function preMigrationBackups(dir: string) {
    const archive = new BackupArchive(dir)
    return archive.list().map((bundle) => archive.verify(bundle.name).name)
  }

  test('native upgrade initializes a fresh database without a backup', ({
    assert,
    test: testCase,
  }) => {
    testCase.timeout(40_000)
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-upgrade-fresh-'))
    try {
      const dbPath = join(root, 'live.db')
      const result = ace(appRoot, dbPath, 'app:upgrade')
      assert.equal(result.status, 0, result.output)
      assert.lengthOf(journal(dbPath), shipped)
      assert.isFalse(result.output.includes('Pre-upgrade backup written'))
      const repeated = ace(appRoot, dbPath, 'app:upgrade')
      assert.equal(repeated.status, 0, repeated.output)
      assert.match(repeated.output, /Already up to date/)
      assert.lengthOf(journal(dbPath), shipped)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test('the production server refuses a database app:upgrade has not prepared', ({
    assert,
    test: testCase,
  }) => {
    testCase.timeout(90_000)
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-unprepared-'))
    try {
      const dbPath = join(root, 'live.db')
      const unrecorded = /the migration record is missing/
      assertServerRefuses(assert, appRoot, dbPath, unrecorded)
      const emptyPath = join(root, 'empty.db')
      writeFileSync(emptyPath, '')
      assertServerRefuses(assert, appRoot, emptyPath, unrecorded)
      assert.deepEqual(tables(emptyPath), [])
      assertServerRefuses(assert, appRoot, join(root, 'no-such-directory/live.db'), /directory/)

      const init = ace(appRoot, dbPath, 'app:upgrade')
      assert.equal(init.status, 0, init.output)
      const scratch = scratchApp(root, {
        '209912310001_add_upgrade_table': `import { BaseSchema } from '@adonisjs/lucid/schema'\nexport default class extends BaseSchema { async up() { this.schema.createTable('upgrade_added', (table) => table.increments('id')) } }\n`,
      })
      assertServerRefuses(assert, scratch, dbPath, /209912310001_add_upgrade_table/)
      assert.notInclude(tables(dbPath), 'upgrade_added')

      const database = new Database(dbPath)
      const { name } = database.prepare('SELECT name FROM adonis_schema ORDER BY id').get() as {
        name: string
      }
      database.prepare('DELETE FROM adonis_schema WHERE name = ?').run(name)
      database.close()
      assertServerRefuses(assert, appRoot, dbPath, new RegExp(name))
      assert.lengthOf(journal(dbPath), shipped - 1)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test('native upgrade backs up an existing database before migrating and refuses a failed backup', ({
    assert,
    test: testCase,
  }) => {
    testCase.timeout(90_000)
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-upgrade-pending-'))
    try {
      const dbPath = join(root, 'live.db')
      const init = ace(appRoot, dbPath, 'app:upgrade')
      assert.equal(init.status, 0, init.output)
      const scratch = scratchApp(root, {
        '209912310001_add_upgrade_table': `import { BaseSchema } from '@adonisjs/lucid/schema'\nexport default class extends BaseSchema { async up() { this.schema.createTable('upgrade_added', (table) => table.increments('id')) } }\n`,
      })

      const blockedDir = join(root, 'occupied')
      writeFileSync(blockedDir, 'not a directory')
      const blocked = ace(scratch, dbPath, 'app:upgrade', blockedDir)
      assertSafeFailure(assert, blocked, /Upgrade failed/)
      assert.lengthOf(journal(dbPath), shipped)
      assert.notInclude(tables(dbPath), 'upgrade_added')

      const upgrade = ace(scratch, dbPath, 'app:upgrade')
      assert.equal(upgrade.status, 0, upgrade.output)
      assert.match(upgrade.output, /Pre-upgrade backup written/)
      assert.lengthOf(journal(dbPath), shipped + 1)
      assert.include(tables(dbPath), 'upgrade_added')
      const backups = join(root, 'live.db.backups')
      const [backup, ...others] = preMigrationBackups(backups)
      assert.isDefined(backup)
      assert.lengthOf(others, 0)
      assert.lengthOf(journal(join(backups, backup!, 'db.sqlite')), shipped)
      assert.notInclude(tables(join(backups, backup!, 'db.sqlite')), 'upgrade_added')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test('upgrade preserves audit history and can retry a refused conversion', ({
    assert,
    test: testCase,
  }) => {
    testCase.timeout(90_000)
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-audit-upgrade-'))
    try {
      const dbPath = join(root, 'live.db')
      const previous = scratchApp(root, {})
      rmSync(join(previous, 'database/migrations/1791763238000_migrate_audit_events.ts'), {
        force: true,
      })
      const init = ace(previous, dbPath, 'app:upgrade')
      assert.equal(init.status, 0, init.output)
      const now = '2025-01-01T00:00:00.123Z'
      const database = new Database(dbPath)
      try {
        const insert = database.prepare(
          'INSERT INTO audit_entries (id, company_id, actor_id, operation, entity, entity_id, details, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)'
        )
        insert.run(
          'first',
          'deleted-company',
          'former-user',
          'allocation.createGroup',
          'planning',
          'request-id',
          '{"changedFields":["allocations"]}',
          now,
          now
        )
        insert.run(
          'second',
          'other',
          null,
          'identity.owner_recovery_issued',
          'user',
          'owner',
          '{"changedFields":["credential"]}',
          now,
          now
        )
        insert.run('third', 'other', null, 'unknown.operation', 'company', null, null, now, now)
      } finally {
        database.close()
      }

      const refused = ace(appRoot, dbPath, 'app:upgrade')
      assertSafeFailure(assert, refused, /Unmapped audit operation/)
      assert.notInclude(tables(dbPath), 'audit_events')
      const retained = new Database(dbPath)
      try {
        assert.deepEqual(
          retained.prepare('SELECT id FROM audit_entries ORDER BY id').pluck().all(),
          ['first', 'second', 'third']
        )
        retained
          .prepare("UPDATE audit_entries SET operation = 'company.initialized' WHERE id = 'third'")
          .run()
      } finally {
        retained.close()
      }

      const retried = ace(appRoot, dbPath, 'app:upgrade')
      assert.equal(retried.status, 0, retried.output)
      assert.notInclude(tables(dbPath), 'audit_entries')
      const migrated = new Database(dbPath, { readonly: true })
      try {
        const rows = migrated
          .prepare(
            `SELECT scope_id, actor_id, action, subject_type, subject_id, recorded_at,
            json_extract(metadata, '$.legacyId') AS legacy_id, json_extract(metadata, '$.operation') AS operation,
            json_extract(metadata, '$.changedFields') AS fields
          FROM audit_events ORDER BY legacy_id`
          )
          .raw()
          .all()
        assert.deepEqual(rows, [
          [
            'deleted-company',
            'former-user',
            'allocation.create_group',
            'planning',
            'request-id',
            now,
            'first',
            'allocation.createGroup',
            '["allocations"]',
          ],
          [
            'other',
            null,
            'identity.owner_recovery_issued',
            'user',
            'owner',
            now,
            'second',
            'identity.owner_recovery_issued',
            '["credential"]',
          ],
          [
            'other',
            null,
            'company.initialized',
            null,
            null,
            now,
            'third',
            'company.initialized',
            null,
          ],
        ])
      } finally {
        migrated.close()
      }
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test('upgrade refuses a database missing a shipped migration record', ({
    assert,
    test: testCase,
  }) => {
    testCase.timeout(40_000)
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-upgrade-drift-'))
    try {
      const dbPath = join(root, 'live.db')
      const init = ace(appRoot, dbPath, 'app:upgrade')
      assert.equal(init.status, 0, init.output)
      const database = new Database(dbPath)
      database.prepare('DELETE FROM adonis_schema').run()
      database.close()
      const drift = ace(appRoot, dbPath, 'app:upgrade')
      assert.equal(drift.status, 1, drift.output)
      assert.lengthOf(journal(dbPath), 0)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test('a failing later migration rolls back its own DDL after an earlier file commits', ({
    assert,
    test: testCase,
  }) => {
    testCase.timeout(90_000)
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-upgrade-failure-'))
    try {
      const dbPath = join(root, 'live.db')
      const init = ace(appRoot, dbPath, 'app:upgrade')
      assert.equal(init.status, 0, init.output)
      const scratch = scratchApp(root, {
        '209912310001_commit_before_failure': `import { BaseSchema } from '@adonisjs/lucid/schema'\nexport default class extends BaseSchema { async up() { this.schema.createTable('upgrade_committed', (table) => table.increments('id')) } }\n`,
        '209912310002_fail_after_ddl': `import { BaseSchema } from '@adonisjs/lucid/schema'\nexport default class extends BaseSchema { async up() { this.schema.createTable('upgrade_rolled_back', (table) => table.increments('id')); this.schema.raw('SELECT * FROM table_that_does_not_exist') } }\n`,
      })

      const upgrade = ace(scratch, dbPath, 'app:upgrade')
      assertSafeFailure(assert, upgrade, /Upgrade failed: .*table_that_does_not_exist/)
      assert.lengthOf(journal(dbPath), shipped + 1)
      assert.include(tables(dbPath), 'upgrade_committed')
      assert.notInclude(tables(dbPath), 'upgrade_rolled_back')
      const [backup] = preMigrationBackups(join(root, 'live.db.backups'))
      assert.isDefined(backup)
      assert.lengthOf(journal(join(root, 'live.db.backups', backup!, 'db.sqlite')), shipped)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test('upgrade fallback creates a private backup directory without changing its parent', async ({
    assert,
  }) => {
    const root = await realpath(await mkdtemp(join(tmpdir(), 'capacitylens-upgrade-')))
    try {
      const databasePath = join(root, 'live.db')
      const database = new Database(databasePath)
      try {
        database.prepare('CREATE TABLE entries (id INTEGER PRIMARY KEY)').run()
        const parent = await stat(root)
        const parentMode = parent.mode & 0o777
        // Without a configured backup directory, db:upgrade writes beside the database.
        const dir = `${databasePath}.backups`
        const archive = new BackupArchive(dir)
        archive.prepareDirectory()
        const bundle = await archive.create({ source: { database } })
        const file = join(bundle.path, 'db.sqlite')
        assert.equal(archive.verify(bundle.name).path, bundle.path)
        const afterParent = await stat(root)
        const backupDirectory = await stat(dir)
        const backupFile = await stat(file)
        assert.equal(afterParent.mode & 0o777, parentMode)
        assert.equal(backupDirectory.mode & 0o777, 0o700)
        assert.equal(backupFile.mode & 0o777, 0o400)
      } finally {
        database.close()
      }
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  test('upgrade prepares the configured pre-migration destination on first use', ({
    assert,
    test: t,
  }) => {
    t.timeout(60_000)
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-upgrade-configured-'))
    try {
      const live = join(root, 'live.db')
      assert.equal(ace(appRoot, live, 'app:upgrade').status, 0)
      const directory = join(root, 'scheduled')
      // With nothing pending the package writes no bundle, so nothing prepares the destination.
      const current = ace(appRoot, live, 'app:upgrade', directory)
      assert.equal(current.status, 0, current.output)
      assert.isFalse(existsSync(directory))
      const scratch = scratchApp(root, {
        '209912310001_add_upgrade_table': `import { BaseSchema } from '@adonisjs/lucid/schema'\nexport default class extends BaseSchema { async up() { this.schema.createTable('upgrade_added', (table) => table.increments('id')) } }\n`,
      })
      const upgrade = ace(scratch, live, 'app:upgrade', directory)
      assert.equal(upgrade.status, 0, upgrade.output)
      assert.deepEqual(new BackupArchive(directory).list(), [])
      const actual = join(directory, 'pre-migration')
      const archive = new BackupArchive(actual)
      const bundles = archive.list()
      assert.lengthOf(bundles, 1)
      assert.equal(archive.verify(bundles[0]!.name).path, bundles[0]!.path)
      assert.lengthOf(journal(join(bundles[0]!.path, 'db.sqlite')), shipped)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})
