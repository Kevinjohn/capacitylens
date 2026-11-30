import { isSupportedNodeVersion } from '#bin/node_version'
import { test } from '@japa/runner'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { PORT_LANE_CEILING, portsForPortLane, resolvePortLane } from '@capacitylens/tooling/ports'

test.group('node entry', () => {
  test('native web and Ace entries refuse unsupported Node before creating a database', ({
    assert,
    test: t,
  }) => {
    t.timeout(40000)
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-node-entry-'))
    try {
      const preload = join(root, 'version.cjs')
      writeFileSync(
        preload,
        "Object.defineProperty(process.versions, 'node', { value: '24.18.0' })"
      )
      for (const args of [
        ['ace.js', 'app:upgrade'],
        ['--import=@poppinss/ts-exec', 'bin/server.ts'],
      ]) {
        const database = join(root, `${args.length}.db`)
        const result = spawnSync(process.execPath, ['--require', preload, ...args], {
          cwd: process.cwd(),
          encoding: 'utf8',
          timeout: 15000,
          env: { ...process.env, CAPACITYLENS_DB: database },
        })
        assert.notEqual(result.status, 0)
        assert.match(
          `${result.stdout}\n${result.stderr}`,
          /requires Node >=24.19.0 <25 or >=26.9.0 <27/
        )
        assert.isFalse(existsSync(database))
      }
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test('native server runtime versions preserve the released acceptance boundary', ({ assert }) => {
    for (const version of ['24.19.0', '24.21.0', '26.9.0', '26.11.1'])
      assert.isTrue(isSupportedNodeVersion(version), version)
    for (const version of ['22.0.0', '24.18.9', '25.0.0', '26.8.9', '27.0.0', '24.19', 'v24.19.0'])
      assert.isFalse(isSupportedNodeVersion(version), version)
  })

  test('native web entry reports an invalid environment through the framework printer', ({
    assert,
    test: t,
  }) => {
    t.timeout(40000)
    const environment = { ...process.env }
    // An empty value overrides a local .env file; deleting the key would let that file supply it.
    environment.APP_KEY = ''
    const result = spawnSync(process.execPath, ['--import=@poppinss/ts-exec', 'bin/server.ts'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: 15000,
      env: environment,
    })
    const output = `${result.stdout}\n${result.stderr}`
    assert.equal(result.status, 1, output)
    assert.match(output, /Missing environment variable "APP_KEY"/)
    // An error thrown outside the Ignitor chain reaches Node's own uncaught-exception dump instead.
    assert.notMatch(output, /Node\.js v\d/)
  })

  test('native web entry refuses invalid backup retention and production-only settings before opening the database', ({
    assert,
    test: t,
  }) => {
    t.timeout(60000)
    const root = mkdtempSync(join(tmpdir(), 'capacitylens-node-entry-'))
    try {
      // Empty values override a local .env file, so only the setting under test is refused.
      const quiet = {
        CAPACITYLENS_CREATE_ADMIN_ADMIN: 'false',
        CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD: '',
        CAPACITYLENS_ALLOW_RESET: 'false',
        CAPACITYLENS_FIXED_TODAY: '',
        CAPACITYLENS_RATE_LIMIT: '',
        CAPACITYLENS_BACKUP_KEEP: '',
      }
      for (const [settings, refusal] of [
        [
          { CAPACITYLENS_BACKUP_KEEP: '12.5' },
          /CAPACITYLENS_BACKUP_KEEP must be an integer from 1 to 10000/,
        ],
        [
          { CAPACITYLENS_BACKUP_KEEP: '10001' },
          /CAPACITYLENS_BACKUP_KEEP must be an integer from 1 to 10000/,
        ],
        [
          { NODE_ENV: 'production', CAPACITYLENS_ALLOW_RESET: 'true' },
          /CAPACITYLENS_ALLOW_RESET is forbidden in production/,
        ],
        [
          { NODE_ENV: 'production', CAPACITYLENS_RATE_LIMIT: '0' },
          /CAPACITYLENS_RATE_LIMIT must be an integer from 1 to 1,000,000 in production/,
        ],
      ] as const) {
        const database = join(root, `${Object.values(settings).join('-')}.db`)
        const result = spawnSync(
          process.execPath,
          ['--import=@poppinss/ts-exec', 'bin/server.ts'],
          {
            cwd: process.cwd(),
            encoding: 'utf8',
            timeout: 15000,
            env: { ...process.env, ...quiet, ...settings, CAPACITYLENS_DB: database },
          }
        )
        const output = `${result.stdout}\n${result.stderr}`
        assert.equal(result.status, 1, output)
        assert.match(output, refusal)
        assert.isFalse(existsSync(database), output)
      }
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test('test entry exits at once against a stale test database and names the file', ({
    assert,
    test: t,
  }) => {
    t.timeout(40000)
    // The test entry derives its database from the port lane, so the child runs on the next port
    // lane and this run's own database is untouched.
    const portLane = (resolvePortLane() + 1) % PORT_LANE_CEILING
    const database = join(process.cwd(), 'tmp', `japa-${portsForPortLane(portLane).testHttp}.db`)
    const kept = `${database}.kept`
    const hadDatabase = existsSync(database)
    if (hadDatabase) renameSync(database, kept)
    try {
      // A database from before a baseline edit: it has product tables but fails the integrity check.
      const stale = new DatabaseSync(database)
      stale.exec('CREATE TABLE companies (id TEXT PRIMARY KEY)')
      stale.close()
      const result = spawnSync(process.execPath, ['--import=@poppinss/ts-exec', 'bin/test.ts'], {
        cwd: process.cwd(),
        encoding: 'utf8',
        timeout: 15000,
        // SIGKILL, so the result shows a signal whenever the entry had to be stopped.
        killSignal: 'SIGKILL',
        env: { ...process.env, CAPACITYLENS_PORT_LANE: String(portLane) },
      })
      const output = `${result.stdout}\n${result.stderr}`
      assert.isNull(result.signal, `the test entry hung: ${output}`)
      assert.equal(result.status, 1, output)
      assert.include(output, `Delete ${database} and run the tests again`)
    } finally {
      for (const suffix of ['', '-wal', '-shm']) rmSync(`${database}${suffix}`, { force: true })
      if (hadDatabase) renameSync(kept, database)
    }
  })
})
