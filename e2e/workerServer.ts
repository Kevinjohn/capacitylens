import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import type { ChildProcess } from 'node:child_process'
import { readdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isProcessTreeRunning, terminateProcessTree } from '../packages/tooling/devProcesses.mjs'
import { startDrainProxy } from './drainProxy.ts'
import type { DrainProxy } from './drainProxy.ts'
import { configureServerTarget, prepareServerTemplate } from './serverTestState.ts'
import type { ServerTarget } from './serverTestState.ts'

const backendDirectory = fileURLToPath(new URL('../apps/backend/', import.meta.url))
const launcher = join(backendDirectory, 'scripts/e2e_server.mjs')
const readinessTimeoutMs = 120_000
const startAttempts = 3

/** One Playwright worker's API, serving the built SPA, its SQLite file and the proxy in front. */
export interface WorkerServer {
  target: ServerTarget
  baseURL: string
  /** Every browser and fixture request reaches the API through this proxy. */
  proxy: DrainProxy
  /** The API's own loopback port, behind the proxy. */
  apiPort: number
  /** The launcher's process id, which is also its process group id. */
  launcherPid: number
  stop: () => Promise<void>
}

/** Ask the kernel for a free loopback port; the server binds it moments later. */
function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      probe.close(() =>
        typeof address === 'object' && address
          ? resolvePort(address.port)
          : reject(new Error('The kernel did not assign a port.'))
      )
    })
  })
}

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ESRCH') return false
    if (code === 'EPERM') return true
    throw error
  }
}

/** Remove files only after both the abandoned worker and the launcher group have gone. */
function removeAbandonedDatabases() {
  const directory = join(backendDirectory, 'tmp')
  for (const name of readdirSync(directory)) {
    const ownership =
      /^(?<database>e2e-worker-(?<workerPid>[1-9]\d*)-[a-f0-9-]{36}\.db)\.group-(?<launcherPid>[1-9]\d*)$/.exec(
        name
      )?.groups
    if (!ownership) continue
    const { database, workerPid, launcherPid } = ownership
    if (
      !database ||
      processAlive(Number(workerPid)) ||
      isProcessTreeRunning({ pid: Number(launcherPid) })
    )
      continue
    removeDatabase(join(directory, database), Number(launcherPid))
  }
}

function removeDatabase(databasePath: string, launcherPid: number | undefined) {
  // Remove the launcher marker last, so a later worker can finish interrupted cleanup.
  for (const suffix of ['', '-wal', '-shm', '.template', '-mail'])
    rmSync(`${databasePath}${suffix}`, { recursive: true, force: true })
  if (launcherPid !== undefined) rmSync(`${databasePath}.group-${launcherPid}`, { force: true })
}

function createLauncherCleanup(child: ChildProcess, target: ServerTarget) {
  let exited = false
  return async (graceMs?: number) => {
    if (!exited) {
      await terminateProcessTree(child, graceMs === undefined ? undefined : { graceMs })
      if (isProcessTreeRunning(child))
        throw new Error(
          `The E2E API process group ${child.pid} did not exit. Its database was retained.`
        )
      // A file or proxy cleanup retry must never probe the retired group ID.
      exited = true
    }
    removeDatabase(target.databasePath, child.pid)
  }
}

/**
 * Wait until the server this launch started answers on its port. A 200 alone is not enough: a
 * process that took the port first answers too, so the server must also allow `probeOrigin`,
 * which only this launch's CORS list names.
 */
async function waitForReady(
  child: ChildProcess,
  url: string,
  probeOrigin: string,
  output: () => string
) {
  const deadline = Date.now() + readinessTimeoutMs
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null)
      throw new Error(
        `The E2E API exited before readiness (${child.exitCode ?? child.signalCode}).\n${output()}`
      )
    try {
      const response = await fetch(url, {
        headers: { origin: probeOrigin },
        signal: AbortSignal.timeout(1_000),
      })
      await response.arrayBuffer()
      if (response.ok && response.headers.get('access-control-allow-origin') === probeOrigin) return
    } catch {
      // The listener is not up yet; the bounded loop keeps polling.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 100))
  }
  throw new Error(
    `The E2E API was not ready at ${url} within ${readinessTimeoutMs} ms.\n${output()}`
  )
}

function launch(port: number, proxy: DrainProxy, target: ServerTarget) {
  const probeOrigin = `http://start-${randomUUID()}.invalid`
  // Its own process group, so the teardown stops the launcher and the server it starts together.
  // The IPC channel stops them when this worker dies without a teardown.
  const child = spawn(
    process.execPath,
    [
      launcher,
      'db',
      '--port',
      String(port),
      '--public-port',
      String(proxy.port),
      '--database',
      target.databasePath,
      '--probe-origin',
      probeOrigin,
    ],
    { cwd: backendDirectory, detached: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] }
  )
  let output = ''
  const keep = (chunk: Buffer) => {
    output = `${output}${chunk.toString('utf8')}`.slice(-12_000)
  }
  child.stdout?.on('data', keep)
  child.stderr?.on('data', keep)
  child.once('error', (error) => keep(Buffer.from(`\n${error.stack ?? error.message}`)))
  return {
    child,
    async ready() {
      proxy.forwardTo(port)
      await waitForReady(
        child,
        `http://127.0.0.1:${proxy.port}/health/ready`,
        probeOrigin,
        () => output
      )
    },
  }
}

/**
 * Start this worker's API on a free port with its own SQLite file, behind a drain proxy, and
 * snapshot its company.
 *
 * Nothing is shared with another worker or another run: the kernel hands out both ports and the
 * database name includes this worker's PID and a unique suffix. Another process can take the API
 * port between the probe and the bind. Readiness requires this launch's CORS origin, so a failed
 * bind is retried on a new port. The proxy binds its own port directly, and the browser only
 * ever sees that one.
 */
export async function startWorkerServer({
  apiPort: nextApiPort = freePort,
}: {
  /** Chooses the API's port for each start attempt; tests use it to stage a taken port. */
  apiPort?: () => Promise<number>
} = {}): Promise<WorkerServer> {
  removeAbandonedDatabases()
  const databasePath = join(backendDirectory, 'tmp', `e2e-worker-${process.pid}-${randomUUID()}.db`)
  const proxy = await startDrainProxy()
  const target: ServerTarget = Object.freeze({
    api: `http://localhost:${proxy.port}`,
    databasePath,
    templatePath: `${databasePath}.template`,
  })
  try {
    let lastError: unknown
    for (let attempt = 1; attempt <= startAttempts; attempt += 1) {
      const apiPort = await nextApiPort()
      const { child, ready } = launch(apiPort, proxy, target)
      const stopLauncher = createLauncherCleanup(child, target)
      try {
        await ready()
      } catch (error) {
        lastError = error
        await stopLauncher()
        continue
      }
      try {
        prepareServerTemplate(target)
        configureServerTarget(target)
      } catch (error) {
        await stopLauncher(10_000)
        throw error
      }
      let stopping: Promise<void> | undefined
      const stop = () =>
        (stopping ??= stopLauncher(10_000)
          .finally(() => proxy.close())
          .catch((error: unknown) => {
            stopping = undefined
            throw error
          }))
      return { target, baseURL: target.api, proxy, apiPort, launcherPid: child.pid ?? 0, stop }
    }
    throw lastError
  } catch (error) {
    await proxy.close()
    throw error
  }
}
