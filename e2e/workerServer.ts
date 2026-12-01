import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import type { ChildProcess } from 'node:child_process'
import { readdirSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { terminateProcessTree } from '../tooling/devProcesses.mjs'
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
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** Remove the files of workers that died before their teardown ran. */
function removeAbandonedDatabases() {
  const directory = join(backendDirectory, 'tmp')
  for (const name of readdirSync(directory)) {
    const owner = /^e2e-worker-(\d+)\.db/.exec(name)?.[1]
    if (owner && !processAlive(Number(owner)))
      rmSync(join(directory, name), { recursive: true, force: true })
  }
}

function removeDatabase(target: ServerTarget) {
  // `-mail` is the server's captured-mail directory.
  for (const suffix of ['', '-wal', '-shm', '.template', '-mail'])
    rmSync(`${target.databasePath}${suffix}`, { recursive: true, force: true })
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

async function launch(
  port: number,
  proxy: DrainProxy,
  target: ServerTarget
): Promise<ChildProcess> {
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
  try {
    proxy.forwardTo(port)
    await waitForReady(
      child,
      `http://127.0.0.1:${proxy.port}/health/ready`,
      probeOrigin,
      () => output
    )
    return child
  } catch (error) {
    await terminateProcessTree(child)
    throw error
  }
}

/**
 * Start this worker's API on a free port with its own SQLite file, behind a drain proxy, and
 * snapshot its company.
 *
 * Nothing is shared with another worker or another run: the kernel hands out both ports and the
 * file is named after this worker's process. Another process can take the API port between the
 * probe and the bind. Its answers never prove readiness, which needs this start's own CORS origin,
 * so the launch fails when the server cannot bind and is retried on a new port. The proxy binds
 * its own port directly, and the browser only ever sees that one.
 */
export async function startWorkerServer({
  apiPort: nextApiPort = freePort,
}: {
  /** Chooses the API's port for each start attempt; tests use it to stage a taken port. */
  apiPort?: () => Promise<number>
} = {}): Promise<WorkerServer> {
  removeAbandonedDatabases()
  const databasePath = join(backendDirectory, 'tmp', `e2e-worker-${process.pid}.db`)
  const proxy = await startDrainProxy()
  const target: ServerTarget = Object.freeze({
    api: `http://localhost:${proxy.port}`,
    databasePath,
    templatePath: `${databasePath}.template`,
  })
  let lastError: unknown
  for (let attempt = 1; attempt <= startAttempts; attempt += 1) {
    let child: ChildProcess
    const apiPort = await nextApiPort()
    try {
      child = await launch(apiPort, proxy, target)
    } catch (error) {
      lastError = error
      removeDatabase(target)
      continue
    }
    const stop = async () => {
      await terminateProcessTree(child, { graceMs: 10_000 })
      await proxy.close()
      removeDatabase(target)
    }
    try {
      configureServerTarget(target)
      prepareServerTemplate(target)
    } catch (error) {
      await stop()
      throw error
    }
    return { target, baseURL: target.api, proxy, apiPort, launcherPid: child.pid ?? 0, stop }
  }
  await proxy.close()
  throw lastError
}
