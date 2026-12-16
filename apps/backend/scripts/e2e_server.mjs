import { spawn, spawnSync } from 'node:child_process'
import { rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startMailSink } from '@capacitylens/tooling/e2eMailbox'

const flavour = process.argv[2]
if (flavour !== 'db') {
  console.error(`Expected db flavour; received ${JSON.stringify(flavour)}`)
  process.exit(2)
}

/** The value after `name`, or undefined when the flag is absent. */
function option(name) {
  const index = process.argv.indexOf(name)
  return index === -1 ? undefined : process.argv[index + 1]
}

// Each server belongs to one Playwright worker, which chooses its port and SQLite file. The
// browser reaches it through the worker's proxy, so its public origin names the proxy's port.
const workerPort = option('--port')
const workerPublicPort = option('--public-port')
const workerDatabase = option('--database')
// An origin unique to this start, which only this server's CORS answer names, so the worker can
// tell its own server from another process that took the port first.
const probeOrigin = option('--probe-origin')
const portPattern = /^[1-9]\d*$/
if (
  !portPattern.test(workerPort ?? '') ||
  !portPattern.test(workerPublicPort ?? '') ||
  !workerDatabase
)
  throw new Error(
    'Database E2E servers require --port <n>, --public-port <n> and --database <file>.'
  )
const port = Number(workerPort)
const publicPort = Number(workerPublicPort)
const database = workerDatabase
const serverDirectory = new URL('../', import.meta.url)
// A Playwright worker starts this script with an IPC channel, which closes when the worker exits,
// even when it is killed; the server then stops instead of outliving the run.
if (process.channel) {
  process.once('disconnect', () => process.kill(process.pid, 'SIGTERM'))
  // Publish ownership before creating the database or mailbox, even if the worker has died.
  writeFileSync(resolve(fileURLToPath(serverDirectory), `${database}.group-${process.pid}`), '')
}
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
  CAPACITYLENS_RATE_LIMIT: '1000000',
  PORT: String(port),
  CAPACITYLENS_CREATE_ADMIN_ADMIN: '1',
  CAPACITYLENS_BOOTSTRAP_ADMIN_PASSWORD: 'auth-e2e-password-2026',
  CAPACITYLENS_ALLOW_OPEN_SIGN_UP: '1',
  CAPACITYLENS_PUBLIC_URL: `http://localhost:${publicPort}`,
  CAPACITYLENS_CORS_ORIGIN: [
    `http://localhost:${publicPort}`,
    `http://127.0.0.1:${publicPort}`,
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
runAce(['db:seed', '--files=database/seeders/main_seeder.ts'])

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
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopping = true
    child.kill(signal)
  })
}
child.on('exit', (code, signal) => {
  mailSink.close()
  if (stopping) {
    // An open IPC channel would keep this process alive after its server has stopped.
    if (process.connected) process.disconnect()
    return
  }
  if (signal) process.kill(process.pid, signal)
  else process.exit(code ?? 1)
})
