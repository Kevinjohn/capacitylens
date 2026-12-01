import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { portInUse } from '../../tooling/devProcesses.mjs'
import { resetServer } from '../../e2e/serverTestState.ts'
import { startWorkerServer } from '../../e2e/workerServer.ts'

const workerServerUrl = new URL('../../e2e/workerServer.ts', import.meta.url).href

async function waitUntil(condition, description, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await condition()) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  assert.fail(`Timed out waiting until ${description}.`)
}

/** Start a worker server in a child process standing in for a Playwright worker. */
function startInWorker() {
  const child = spawn(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const { startWorkerServer } = await import(${JSON.stringify(workerServerUrl)});
const { target, apiPort, launcherPid } = await startWorkerServer();
process.stdout.write(JSON.stringify({ target, apiPort, launcherPid }) + '\\n');
setInterval(() => {}, 1000);`,
    ],
    { stdio: ['ignore', 'pipe', 'inherit'] }
  )
  const started = new Promise((resolve, reject) => {
    let output = ''
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      output += chunk
      if (output.includes('\n')) resolve(JSON.parse(output))
    })
    child.once('exit', (code, signal) => reject(new Error(`worker exited (${code ?? signal})`)))
  })
  return { child, started }
}

function processGroupAlive(group) {
  try {
    process.kill(-group, 0)
    return true
  } catch (error) {
    if (error.code === 'ESRCH') return false
    throw error
  }
}

/** The API behind the proxy is gone: its port is free and its launcher's process group is empty. */
async function apiStopped({ apiPort, launcherPid }) {
  return !processGroupAlive(launcherPid) && !(await portInUse(apiPort))
}

test(
  'a killed worker takes its server down, and the next worker removes the files it left',
  { timeout: 180_000 },
  async () => {
    const worker = startInWorker()
    const killed = await worker.started
    const abandoned = killed.target
    try {
      assert.equal(await portInUse(killed.apiPort), true)
      assert.equal(processGroupAlive(killed.launcherPid), true)
      worker.child.kill('SIGKILL')
      await waitUntil(() => apiStopped(killed), 'the killed worker’s API stopped')
      assert.equal(existsSync(abandoned.databasePath), true, 'a killed worker runs no teardown')

      const server = await startWorkerServer()
      try {
        assert.equal(existsSync(abandoned.databasePath), false)
        assert.equal(existsSync(abandoned.templatePath), false)
        assert.notEqual(server.target.databasePath, abandoned.databasePath)
      } finally {
        await server.stop()
      }
      assert.equal(await apiStopped(server), true, 'stop ends the API and its launcher')
      assert.equal(await portInUse(server.proxy.port), false, 'stop closes the proxy')
      for (const path of [server.target.databasePath, server.target.templatePath])
        assert.equal(existsSync(path), false, path)
    } finally {
      worker.child.kill('SIGKILL')
      // A server left behind by a failed run must not outlive the test.
      if (processGroupAlive(killed.launcherPid)) process.kill(-killed.launcherPid, 'SIGKILL')
    }
  }
)

test(
  'company resets preserve identities and sessions and clear history',
  { timeout: 180_000 },
  async () => {
    const server = await startWorkerServer()
    const { target } = server
    const database = new DatabaseSync(target.databasePath)
    try {
      database.exec('PRAGMA busy_timeout = 5000')
      const admin = database.prepare("SELECT id FROM users WHERE email='admin@admin.admin'").get()
      const now = new Date().toISOString()
      const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
      database
        .prepare('INSERT INTO adonis_sessions (id, data, user_id, expires_at) VALUES (?, ?, ?, ?)')
        .run('preserved-session', '{}', admin.id, expires)
      const session = database
        .prepare(
          'INSERT INTO account_sessions (user_id, handle_hash, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)'
        )
        .run(admin.id, 'a'.repeat(64), now, now, expires)
      const preserved = Object.fromEntries(
        ['users', 'adonis_sessions', 'account_sessions', 'account_admissions'].map((table) => [
          table,
          database.prepare(`SELECT * FROM "${table}"`).all(),
        ])
      )
      const clients = database.prepare('SELECT * FROM clients ORDER BY id').all()
      database.prepare("UPDATE clients SET name='Changed client' WHERE id='c-acme'").run()
      database
        .prepare("UPDATE company_planning_revisions SET revision=42 WHERE company_id='a-studio'")
        .run()
      database
        .prepare(
          'INSERT INTO deleted_batches (id, company_id, actor_id, account_session_id, mutation_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(
          'pending-group',
          'a-studio',
          admin.id,
          session.lastInsertRowid,
          'deleted-mutation',
          now
        )
      database
        .prepare(
          'INSERT INTO request_receipts (id, scope_id, command_id, operation, request_key, payload_hash, state, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )
        .run('receipt', 'a-studio', 'command', 'operation', 'key', 'hash', 'committed', now, now)

      resetServer({ target })
      assert.deepEqual(database.prepare('SELECT * FROM clients ORDER BY id').all(), clients)
      assert.equal(
        database.prepare('SELECT revision FROM company_planning_revisions').get().revision,
        0
      )
      for (const table of ['deleted_batches', 'request_receipts'])
        assert.equal(
          database.prepare(`SELECT COUNT(*) AS count FROM "${table}"`).get().count,
          0,
          table
        )
      for (const [table, rows] of Object.entries(preserved))
        assert.deepEqual(database.prepare(`SELECT * FROM "${table}"`).all(), rows, table)
      assert.deepEqual(
        database.prepare('SELECT scope_id, user_id, role, status FROM memberships').all(),
        [{ scope_id: 'a-studio', user_id: admin.id, role: 'owner', status: 'active' }].map((row) =>
          Object.assign(Object.create(null), row)
        )
      )
      assert.equal((await fetch(`${target.api}/health/ready`)).ok, true)

      resetServer({ target, withSeed: false })
      assert.equal(database.prepare('SELECT COUNT(*) AS count FROM companies').get().count, 0)
      assert.equal(database.prepare('SELECT COUNT(*) AS count FROM memberships').get().count, 0)
      assert.deepEqual(
        database.prepare('SELECT * FROM adonis_sessions').all(),
        preserved.adonis_sessions
      )

      resetServer({ target })
      database.prepare('DELETE FROM memberships WHERE user_id = ?').run(admin.id)
      database.prepare('DELETE FROM users WHERE id = ?').run(admin.id)
      assert.throws(() => resetServer({ target }), /administrator is unavailable; restart/)
      assert.equal(database.prepare('SELECT COUNT(*) AS count FROM companies').get().count, 1)
    } finally {
      database.close()
      await server.stop()
    }
  }
)

test(
  'another process answering on the chosen port is not taken for this worker’s server',
  { timeout: 300_000 },
  async () => {
    let probes = 0
    const impostor = createServer((_request, response) => {
      probes += 1
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end('{"status":"ok"}')
    })
    impostor.listen(0, '127.0.0.1')
    await once(impostor, 'listening')
    const taken = impostor.address().port
    const spare = createServer().listen(0, '127.0.0.1')
    await once(spare, 'listening')
    const free = spare.address().port
    await new Promise((resolve) => spare.close(resolve))
    const ports = [taken, free]
    try {
      const server = await startWorkerServer({ apiPort: async () => ports.shift() })
      try {
        assert.ok(probes > 0, 'the readiness probe reached the other process')
        assert.equal(server.apiPort, free, 'the start was retried on a new port')
        assert.equal((await fetch(`${server.target.api}/health/ready`)).ok, true)
      } finally {
        await server.stop()
      }
    } finally {
      impostor.closeAllConnections()
      impostor.close()
    }
  }
)
