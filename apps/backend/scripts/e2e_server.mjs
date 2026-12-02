import { spawn, spawnSync } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { ports } from '@capacitylens/tooling/ports'
import { mailedLinkToken, startMailSink, waitForMailedLink } from '@capacitylens/tooling/e2eMailbox'
import { admitIdentity } from './e2e_identity.mjs'

const flavour = process.argv[2]
if (flavour !== 'db' && flavour !== 'auth') {
  console.error(`Expected db or auth flavour; received ${JSON.stringify(flavour)}`)
  process.exit(2)
}

/** The value after `name`, or undefined when the flag is absent. */
function option(name) {
  const index = process.argv.indexOf(name)
  return index === -1 ? undefined : process.argv[index + 1]
}

const portLane = ports()
// A database server belongs to one Playwright worker, which chooses its port and SQLite file. The
// browser reaches it through the worker's proxy, so its public origin names the proxy's port.
const workerPort = option('--port')
const workerPublicPort = option('--public-port')
const workerDatabase = option('--database')
// An origin unique to this start, which only this server's CORS answer names, so the worker can
// tell its own server from another process that took the port first.
const probeOrigin = option('--probe-origin')
const portPattern = /^[1-9]\d*$/
if (
  flavour === 'db' &&
  (!portPattern.test(workerPort ?? '') ||
    !portPattern.test(workerPublicPort ?? '') ||
    !workerDatabase)
)
  throw new Error(
    'Database E2E servers require --port <n>, --public-port <n> and --database <file>.'
  )
if (flavour === 'auth' && (workerPort || workerPublicPort || workerDatabase || probeOrigin))
  throw new Error('The auth E2E server uses its port lane port and database.')
const port = flavour === 'db' ? Number(workerPort) : portLane.authApi
const publicPort = flavour === 'db' ? Number(workerPublicPort) : port
const database = flavour === 'db' ? workerDatabase : '.auth-e2e.db'
const serverDirectory = new URL('../', import.meta.url)
// A Playwright worker starts this script with an IPC channel, which closes when the worker exits,
// even when it is killed; the server then stops instead of outliving the run.
if (process.channel) {
  process.once('disconnect', () => process.kill(process.pid, 'SIGTERM'))
  // Publish ownership before creating the database or mailbox, even if the worker has died.
  if (flavour === 'db')
    writeFileSync(resolve(fileURLToPath(serverDirectory), `${database}.group-${process.pid}`), '')
}
// A database worker serves the built SPA from its public port; the auth flavour's page comes from
// its Vite server. Naming the page's port keeps the development default origins out of either list.
const webPort = flavour === 'db' ? publicPort : portLane.authWeb
// Account mail goes to a local SMTP sink, which writes each message beside the database for the
// fixtures to read; nothing leaves the machine.
const mailbox = resolve(fileURLToPath(serverDirectory), `${database}-mail`)
const mailSink = await startMailSink(mailbox)
const env = {
  ...process.env,
  NODE_ENV: 'development',
  HOST: '127.0.0.1',
  LOG_LEVEL: 'error',
  APP_KEY: 'capacitylens-e2e-key-0123456789abcdef',
  APP_URL: `http://127.0.0.1:${publicPort}`,
  CAPACITYLENS_DB: database,
  CAPACITYLENS_ALLOW_RESET: '1',
  // Matches FIXED_NOW in e2e/browserTestKit.ts, so the server's today is the browser's.
  CAPACITYLENS_FIXED_TODAY: '2026-06-03',
  CAPACITYLENS_BACKUP_DIR: '',
  // A domain limit from the developer's shell would refuse fixture identities the baseline admits.
  CAPACITYLENS_ALLOWED_EMAIL_DOMAINS: '',
  // The mailer requires STARTTLS with a trusted certificate; the sink's own is trusted here only.
  NODE_EXTRA_CA_CERTS: mailSink.caPath,
  CAPACITYLENS_MAIL_HOST: '127.0.0.1',
  CAPACITYLENS_MAIL_PORT: String(mailSink.port),
  CAPACITYLENS_MAIL_USER: 'e2e',
  CAPACITYLENS_MAIL_PASSWORD: 'e2e-captured-mail',
  CAPACITYLENS_MAIL_FROM: 'e2e@capacitylens.dev',
  CAPACITYLENS_TRUST_PROXY_HEADERS: 'false',
  // The limiter stays in the request path without throttling the suite: at 1,000 requests a
  // minute a fast local run had fixture sign-ins refused with 429 midway through.
  ...(flavour === 'db' ? { CAPACITYLENS_RATE_LIMIT: '1000000' } : {}),
  PORT: String(port),
  // The auth-backed server completes real first-company setup before it creates the
  // membership-free administrator used by recovery/sign-in scenarios.
  CAPACITYLENS_CREATE_ADMIN_ADMIN: flavour === 'auth' ? 'false' : '1',
  CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD: flavour === 'auth' ? '' : 'auth-e2e-password-2026',
  CAPACITYLENS_ALLOW_OPEN_SIGN_UP: '1',
  CAPACITYLENS_PUBLIC_URL: `http://localhost:${publicPort}`,
  CAPACITYLENS_CORS_ORIGIN: [
    `http://localhost:${webPort}`,
    `http://127.0.0.1:${webPort}`,
    ...(probeOrigin ? [probeOrigin] : []),
  ].join(','),
}

for (const suffix of ['', '-wal', '-shm']) {
  rmSync(resolve(fileURLToPath(serverDirectory), `${database}${suffix}`), { force: true })
}

function runAce(args, stdout = 'inherit') {
  const result = spawnSync(process.execPath, ['ace.js', ...args], {
    cwd: serverDirectory,
    env,
    stdio: ['ignore', stdout, 'inherit'],
    encoding: 'utf8',
  })
  if (result.status !== 0) process.exit(result.status ?? 1)
  return result.stdout
}

runAce(['migration:run', '--force', '--no-schema-generate'])
if (flavour === 'db') runAce(['db:seed', '--files=database/seeders/main_seeder.ts'])

/** The operator's printed first-install invitation for the baseline Owner. */
function bootstrapToken() {
  const output = runAce(['admission:bootstrap', 'baseline-owner@capacitylens.dev'], 'pipe')
  const url = /"url":"([^"]+)"/.exec(output)?.[1]
  if (!url) throw new Error('Auth E2E bootstrap did not print an invitation link.')
  const link = new URL(url)
  return new URLSearchParams(link.hash.slice(1)).get('token')
}

const baselineToken = flavour === 'auth' ? bootstrapToken() : undefined

// Boot bin/server.ts directly rather than `ace serve` so parallel E2E workers do not run
// assembler init hooks (such as registry generation) concurrently against the shared workspace.
// The node flags are the ones `ace serve` passes, so stack traces keep TypeScript line numbers.
const child = spawn(
  process.execPath,
  ['--import=@poppinss/ts-exec', '--enable-source-maps', 'bin/server.ts'],
  {
    cwd: serverDirectory,
    stdio: 'inherit',
    env,
  }
)
let stopping = false
let childExited = false
const startupController = new AbortController()
const startupTimeout =
  flavour === 'auth'
    ? setTimeout(
        () =>
          startupController.abort(new Error('Auth E2E baseline setup timed out after 20 seconds.')),
        20_000
      )
    : undefined
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopping = true
    startupController.abort(new Error(`Auth E2E startup interrupted by ${signal}.`))
    child.kill(signal)
  })
}
child.on('exit', (code, signal) => {
  childExited = true
  mailSink.close()
  startupController.abort(new Error('Auth E2E server exited during startup.'))
  if (stopping) {
    // An open IPC channel would keep this process alive after its server has stopped.
    if (process.connected) process.disconnect()
    return
  }
  if (signal) process.kill(process.pid, signal)
  else process.exit(code ?? 1)
})

async function establishAuthFixtureBaseline(signal) {
  const origin = env.CAPACITYLENS_PUBLIC_URL
  const setup = await fetch(`${origin}/api/v1/invitations/acceptance`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    signal,
    body: JSON.stringify({
      token: baselineToken,
      name: 'Clark Kent',
      password: 'auth-e2e-password-2026',
    }),
  })
  if (setup.status !== 201)
    throw new Error(`Auth E2E baseline owner setup failed (${setup.status}).`)
  const cookie = setup.headers
    .getSetCookie()
    .map((value) => value.split(';', 1)[0])
    .join('; ')
  if (!cookie) throw new Error('Auth E2E baseline owner setup did not create a session.')

  const modeResponse = await fetch(`${origin}/api/v1/masquerade`, {
    headers: { cookie, 'sec-fetch-site': 'same-origin' },
    signal,
  })
  const { data: mode } = await modeResponse.json()
  if (modeResponse.status !== 200 || typeof mode.masqueradeToken !== 'string')
    throw new Error(`Auth E2E baseline masquerade context unavailable (${modeResponse.status}).`)

  const company = await fetch(`${origin}/api/v1/installation/company`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      cookie,
      'sec-fetch-site': 'same-origin',
      'X-Masquerade-Context': mode.masqueradeToken,
    },
    signal,
    body: JSON.stringify({ name: 'Daily Planet E2E Baseline' }),
  })
  if (company.status !== 201)
    throw new Error(`Auth E2E baseline company setup failed (${company.status}).`)

  const administrator = await fetch(`${origin}/api/v1/auth/account`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    signal,
    body: JSON.stringify({ email: 'admin@admin.admin', name: 'Bruce Wayne' }),
  })
  // Open sign-up takes no password and signs nobody in; the mailed confirmation link sets it.
  if (administrator.status !== 202)
    throw new Error(
      `Auth E2E membership-free administrator setup failed (${administrator.status}).`
    )
  const link = await waitForMailedLink(mailbox, 'admin@admin.admin', 'verify-email', { signal })
  const confirmation = await fetch(`${origin}/api/v1/auth/email-verification`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    signal,
    body: JSON.stringify({ token: mailedLinkToken(link), password: 'auth-e2e-password-2026' }),
  })
  if (confirmation.status !== 200)
    throw new Error(`Auth E2E administrator confirmation failed (${confirmation.status}).`)
  const databasePath = fileURLToPath(new URL(`../${database}`, import.meta.url))
  admitIdentity(databasePath, 'admin@admin.admin')
}

async function waitForAuthFixtureBaseline(signal) {
  let ready = false
  while (!signal.aborted) {
    try {
      ready = (await fetch(`${env.CAPACITYLENS_PUBLIC_URL}/health/ready`, { signal })).ok
    } catch {
      if (signal.aborted) throw signal.reason
      // The listener may not be ready yet; keep polling until the bounded startup deadline.
    }
    if (ready) break
    await delay(100, undefined, { signal })
  }
  if (signal.aborted) throw signal.reason
  if (!ready) throw new Error('Auth E2E server did not become ready for baseline setup.')
  await establishAuthFixtureBaseline(signal)
}

if (flavour === 'auth') {
  try {
    await waitForAuthFixtureBaseline(startupController.signal)
    console.info('Auth E2E fixture ready')
  } catch (error) {
    const startupError = startupController.signal.aborted ? startupController.signal.reason : error
    stopping = true
    startupController.abort(startupError)
    if (!childExited) child.kill('SIGTERM')
    if (!childExited) await new Promise((resolve) => child.once('exit', resolve))
    throw startupError
  } finally {
    clearTimeout(startupTimeout)
  }
}
