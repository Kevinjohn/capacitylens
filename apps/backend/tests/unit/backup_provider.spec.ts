import { test } from '@japa/runner'
import type { TestContext } from '@japa/runner/core'
import { mock } from 'node:test'
import app from '@adonisjs/core/services/app'
import { chmodSync, existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// @ts-expect-error better-sqlite3 does not publish declarations
import Database from 'better-sqlite3'
import {
  defineConfig,
  BackupArchive,
  SqliteBackup,
  errors as backupErrors,
  type CreateResult,
} from '@kevinjohn/adonisjs-sqlite-backup'
import {
  fakeSqliteBackup,
  type SqliteBackupOverrides,
} from '@kevinjohn/adonisjs-sqlite-backup/testing'
import BackupProvider from '#providers/backup_provider'
import { recordRootLogger } from '#tests/helpers/data/log_capture'
import { operatorFixture } from '#tests/helpers/operator_command_helpers'
import { DAY_MS, LoggedProvider, makeApplication } from '#tests/helpers/unit/providers'

test.group('backup provider', () => {
  test('provider messages reach the logger at their own level', ({ assert, cleanup }) => {
    const calls = recordRootLogger(cleanup, ['info', 'warn', 'error'])
    class ExposedProvider extends BackupProvider {
      write(message: string, level?: 'info' | 'warn' | 'error') {
        this.log(message, level)
      }
    }
    const provider = new ExposedProvider(app)
    provider.write('written')
    provider.write('warned', 'warn')
    provider.write('failed', 'error')
    assert.deepEqual(
      calls.map(({ level, args }) => `${level}: ${String(args[0])}`),
      ['info: written', 'warn: warned', 'error: failed']
    )
  })

  function useClock({ cleanup }: TestContext) {
    mock.timers.enable({ apis: ['setInterval'] })
    cleanup(() => mock.timers.reset())
    return mock.timers
  }

  const created: CreateResult = {
    name: 'bak-utc-20261108-000000-000',
    path: '/test/backups/bundle',
    createdAt: '2026-11-08T00:00:00.000Z',
    manifest: {
      format: 1,
      createdAt: '2026-11-08T00:00:00.000Z',
      bytes: 0,
      sha256: '0'.repeat(64),
      sourceJournalMode: 'wal',
    },
    warnings: [],
  }

  async function useFakeBackup(
    cleanup: TestContext['cleanup'],
    events: string[],
    overrides: SqliteBackupOverrides = {}
  ) {
    const fake = await fakeSqliteBackup(app, {
      livePath: () => '/test/live.db',
      checkSource: () => void events.push('source'),
      prepareDirectory: () => void events.push('directory'),
      create: async () => {
        events.push('create')
        return created
      },
      pruneCooperatively: async () => {
        events.push('prune')
        return { removed: [], abandoned: [], failed: [] }
      },
      ...overrides,
    })
    cleanup(() => fake.restore())
    return fake
  }

  function makeRealBackup(root: string, directory = join(root, 'backups')) {
    const path = join(root, 'source.db')
    const database = new Database(path)
    database.pragma('journal_mode = WAL')
    database.exec(
      "CREATE TABLE adonis_schema(id INTEGER PRIMARY KEY,name TEXT); INSERT INTO adonis_schema VALUES(1,'baseline'); CREATE TABLE entries(id INTEGER PRIMARY KEY)"
    )
    database.close()
    return new SqliteBackup(defineConfig({ directory, keep: 2 }), {
      connection: 'sqlite',
      connections: { sqlite: { client: 'better-sqlite3', connection: { filename: path } } },
    })
  }

  test('one real scheduled backup verifies and a missing root fails without recreating it', async (context) => {
    const { assert, cleanup } = context
    const clock = useClock(context)
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-provider-'))
    const backup = makeRealBackup(root)
    let startupCalled = false
    const fake = await fakeSqliteBackup(app, {
      livePath: () => backup.livePath(),
      checkSource: () => backup.checkSource(),
      prepareDirectory: () => backup.prepareDirectory(),
      create: (options) => {
        startupCalled = true
        return backup.create(options)
      },
      pruneCooperatively: () => backup.pruneCooperatively(),
    })
    const provider = new LoggedProvider(makeApplication('web', backup.config.directory))
    cleanup(async () => {
      await provider.shutdown()
      fake.restore()
      rmSync(root, { recursive: true, force: true })
    })
    provider.ready()
    assert.isTrue(startupCalled, 'startup invoked the real package create')
    const pending = provider.runBackup()
    provider.ready()
    assert.strictEqual(provider.runBackup(), pending)
    const result = await pending
    const archive = new BackupArchive(backup.config.directory)
    assert.equal(archive.verify(result.name).path, result.path)
    assert.lengthOf(archive.list(), 1)
    rmSync(backup.config.directory, { recursive: true })
    clock.tick(DAY_MS)
    await assert.rejects(() => provider.runBackup(), /backup directory.*missing/)
    assert.isFalse(existsSync(backup.config.directory))
    assert.isTrue(provider.messages.some((message) => message.includes('backup FAILED')))
    await provider.shutdown()
    await assert.rejects(() => provider.runBackup(), /stopped/)
  })

  test('the provider schedules only enabled web applications', async (context) => {
    const { assert, cleanup } = context
    const clock = useClock(context)
    const events: string[] = []
    await useFakeBackup(cleanup, events)
    for (const [environment, directory] of [
      ['console', '/test/backups'],
      ['test', '/test/backups'],
      ['web', ''],
    ]) {
      const provider = new LoggedProvider(makeApplication(environment, directory))
      provider.ready()
      clock.tick(DAY_MS)
      await Promise.resolve()
      assert.deepEqual(events, [])
      assert.deepEqual(provider.messages, [])
      await provider.shutdown()
    }
  })

  test('startup after shutdown does not publish a schedule', async (context) => {
    const { assert, cleanup } = context
    const clock = useClock(context)
    const events: string[] = []
    await useFakeBackup(cleanup, events)
    const provider = new LoggedProvider(makeApplication())
    cleanup(() => provider.shutdown())

    await provider.shutdown()
    provider.ready()
    clock.tick(DAY_MS)
    await Promise.resolve()

    assert.deepEqual(events, [])
    assert.deepEqual(provider.messages, [])
  })

  test('startup refuses a backup directory that contains the live database', async (context) => {
    const { assert, cleanup } = context
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-provider-'))
    cleanup(() => rmSync(root, { recursive: true, force: true }))
    chmodSync(root, 0o755)
    const backup = makeRealBackup(root, root)
    let createCalled = false
    const fake = await fakeSqliteBackup(app, {
      livePath: () => backup.livePath(),
      checkSource: () => backup.checkSource(),
      prepareDirectory: () => backup.prepareDirectory(),
      create: async () => {
        createCalled = true
        throw new Error('unexpected create')
      },
    })
    cleanup(() => fake.restore())
    const provider = new LoggedProvider(makeApplication('web', root))
    assert.throws(
      () => provider.ready(),
      /CAPACITYLENS_BACKUP_DIR=.*could not be initialized: backup directory contains the live database/
    )
    assert.isFalse(createCalled)
    assert.equal(statSync(root).mode & 0o777, 0o755, 'refusal precedes directory preparation')
    await provider.shutdown()
  })

  for (const phase of ['source', 'directory'] as const) {
    test(`startup ${phase} failure is fatal before scheduling`, async (context) => {
      const { assert, cleanup } = context
      const clock = useClock(context)
      const events: string[] = []
      await useFakeBackup(cleanup, events, {
        [phase === 'source' ? 'checkSource' : 'prepareDirectory']: () => {
          events.push(phase)
          throw new Error(`${phase} unavailable`)
        },
      })
      const provider = new LoggedProvider(makeApplication())
      assert.throws(
        () => provider.ready(),
        new RegExp(`CAPACITYLENS_BACKUP_DIR=.*could not be initialized: ${phase} unavailable`)
      )
      clock.tick(DAY_MS)
      await Promise.resolve()
      assert.deepEqual(provider.messages, [])
      assert.deepEqual(events, phase === 'source' ? ['source'] : ['source', 'directory'])
      await provider.shutdown()
    })
  }

  test('startup and daily runs skip in-flight work, and shutdown cancels and drains', async (context) => {
    const { assert, cleanup } = context
    const clock = useClock(context)
    const events: string[] = []
    const pending = Promise.withResolvers<CreateResult>()
    await useFakeBackup(cleanup, events, {
      create: () => {
        events.push('create')
        return pending.promise
      },
    })
    const provider = new LoggedProvider(makeApplication())
    cleanup(async () => {
      pending.resolve(created)
      await provider.shutdown()
    })
    provider.ready()
    provider.ready()
    assert.deepEqual(events, ['source', 'directory', 'create'])
    const active = provider.runBackup()
    clock.tick(DAY_MS - 1)
    assert.deepEqual(provider.messages, [])
    clock.tick(1)
    assert.deepEqual(events, ['source', 'directory', 'create'])
    assert.deepEqual(provider.messages, ['backup skipped — previous backup still in flight'])
    assert.strictEqual(provider.runBackup(), active)
    let drained = false
    const stopped = provider.shutdown().then(() => {
      drained = true
    })
    await Promise.resolve()
    assert.isFalse(drained)
    pending.resolve(created)
    await stopped
    assert.deepEqual(events, ['source', 'directory', 'create', 'prune'])
    assert.isTrue(drained)
    assert.include(provider.messages, `backup written ${created.path}`)
    const messages = [...provider.messages]
    clock.tick(DAY_MS)
    await Promise.resolve()
    assert.deepEqual(provider.messages, messages)
    await assert.rejects(() => provider.runBackup(), /stopped/)
  })

  test('failed creates skip prune, later daily runs report warnings and retention failures', async (context) => {
    const { assert, cleanup } = context
    const clock = useClock(context)
    const events: string[] = []
    const createFailure = new Error('copy unavailable')
    const details = mock.method(backupErrors.BackupErrorDetails, 'get', (error: unknown) =>
      error === createFailure ? { cleanupError: new Error('cleanup unavailable') } : undefined
    )
    cleanup(() => details.mock.restore())
    let createImpl: () => Promise<CreateResult> = async () => {
      events.push('create')
      throw createFailure
    }
    let pruneImpl: SqliteBackup['pruneCooperatively'] = async () => {
      events.push('prune')
      return { removed: [], abandoned: [], failed: [] }
    }
    await useFakeBackup(cleanup, events, {
      create: () => createImpl(),
      pruneCooperatively: () => pruneImpl(),
    })
    const provider = new LoggedProvider(makeApplication())
    cleanup(() => provider.shutdown())
    provider.ready()
    await assert.rejects(() => provider.runBackup(), /copy unavailable/)
    assert.deepEqual(events, ['source', 'directory', 'create'])
    assert.deepEqual(provider.messages, [
      'backup FAILED — Error: copy unavailable',
      'backup temp cleanup failed: Error: cleanup unavailable',
    ])
    createImpl = async () => {
      events.push('create')
      return { ...created, warnings: ['journal warning'] }
    }
    for (const pruneFails of [false, true]) {
      pruneImpl = async () => {
        events.push('prune')
        if (pruneFails) throw new Error('retention unavailable')
        return {
          removed: [],
          abandoned: [],
          failed: [{ name: 'old', reason: 'permission refused' }],
        }
      }
      clock.tick(DAY_MS)
      const result = await provider.runBackup()
      assert.equal(result.path, created.path)
      assert.include(provider.messages, 'backup warning: journal warning')
      assert.include(
        provider.messages,
        pruneFails
          ? 'backup retention failed: Error: retention unavailable'
          : 'backup retention left old in place: permission refused'
      )
    }
    assert.lengthOf(
      provider.messages.filter((message) => message.includes('backup FAILED')),
      1
    )
    // Failures and warnings stay visible when LOG_LEVEL is set above info.
    assert.deepEqual(Object.fromEntries(provider.levels), {
      'backup FAILED — Error: copy unavailable': 'error',
      'backup temp cleanup failed: Error: cleanup unavailable': 'error',
      'backup warning: journal warning': 'warn',
      [`backup written ${created.path}`]: 'info',
      'backup retention left old in place: permission refused': 'error',
      'backup retention failed: Error: retention unavailable': 'error',
    })
    assert.deepEqual(events, [
      'source',
      'directory',
      'create',
      'create',
      'prune',
      'create',
      'prune',
    ])
  })

  test('the booted app resolves the package service and its recovery and create commands', async ({
    assert,
    test: t,
    cleanup,
  }) => {
    t.timeout(60_000)
    assert.instanceOf(await app.container.make('sqlite.backup'), SqliteBackup)
    const fixture = operatorFixture()
    cleanup(() => fixture.cleanup())
    const empty = join(fixture.root, 'empty')
    new BackupArchive(empty).prepareDirectory()
    const listed = fixture.command(['db:backup', 'list', '--directory', empty])
    assert.equal(listed.status, 0, listed.output)
    assert.equal(listed.stdout.trim(), '', listed.output)
    const initialized = fixture.command(['app:upgrade'])
    assert.equal(initialized.status, 0, initialized.output)
    const directory = join(fixture.root, 'manual')
    const command = fixture.command(['db:backup', 'create'], {
      CAPACITYLENS_BACKUP_DIR: directory,
    })
    assert.equal(command.status, 0, command.output)
    const archive = new BackupArchive(directory)
    const bundles = archive.list()
    assert.lengthOf(bundles, 1)
    assert.include(command.output, `Backup ${bundles[0]!.name} written to ${bundles[0]!.path}`)
    assert.equal(archive.verify(bundles[0]!.name).path, bundles[0]!.path)
  })
})
