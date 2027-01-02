import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { runSmokeJourney } from './smoke-journey.mjs'

// Runs the release journey against an extracted archive installed as the native guide describes:
// /opt/capacitylens, /etc/capacitylens.env and the packaged systemd unit, as the `capacitylens`
// user. It uses sudo and creates an Owner, so run it only on a disposable host.

const baseUrl = 'http://127.0.0.1:8787'

function sudo(...args) {
  const result = spawnSync('sudo', args, { encoding: 'utf8' })
  if (result.error) throw result.error
  return { status: result.status, output: `${result.stdout}\n${result.stderr}` }
}

/** Runs an operator command as the service user with the service's environment. */
const ace = (...args) =>
  sudo(
    'systemd-run',
    ...['--pipe', '--wait', '--collect', '--quiet', '--uid=capacitylens'],
    ...['-p', 'WorkingDirectory=/opt/capacitylens/apps/backend/build'],
    ...['-p', 'EnvironmentFile=/etc/capacitylens.env', '-p', 'Environment=NODE_ENV=production'],
    ...['/usr/bin/env', 'node', 'ace.js', ...args]
  )

function expectSuccess(result) {
  assert.equal(result.status, 0, result.output)
  return result.output
}

async function waitUntilReady() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const response = await fetch(`${baseUrl}/health/ready`, {
      headers: { connection: 'close' },
    }).catch(() => undefined)
    if (response?.ok) return
    await sleep(500)
  }
  throw new Error('The service did not become ready.')
}

expectSuccess(ace('app:upgrade'))
expectSuccess(sudo('systemctl', 'start', 'capacitylens'))
await waitUntilReady()
const live = await fetch(`${baseUrl}/health/live`, { headers: { connection: 'close' } })
assert.equal(live.status, 200, 'The liveness probe failed')

const page = await fetch(`${baseUrl}/`, { headers: { connection: 'close' } })
assert.equal(page.status, 200, 'The web app did not open')
const scripts = [...(await page.text()).matchAll(/src="([^"]+\.js)"/g)].map((match) => match[1])
assert.ok(scripts.length > 0, 'The web app page names no script')
for (const script of scripts) {
  const response = await fetch(new URL(script, baseUrl), { headers: { connection: 'close' } })
  assert.equal(response.status, 200, `${script} is missing`)
}

await runSmokeJourney({
  baseUrl,
  ace,
  async restart() {
    expectSuccess(sudo('systemctl', 'restart', 'capacitylens'))
    await waitUntilReady()
  },
})

// The service writes a backup each time it starts; `verify` checks the newest completed one.
for (let attempt = 0; attempt < 60; attempt += 1) {
  if (/bak-utc-/.test(expectSuccess(ace('db:backup', 'list')))) break
  await sleep(500)
}
assert.match(expectSuccess(ace('db:backup', 'verify')), /bak-utc-/, 'No startup backup to verify')
console.log(
  'Archive smoke: database, service, first Owner, a booking, restart and startup backup passed.'
)
