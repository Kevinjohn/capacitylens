import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { runSmokeJourney } from '../smoke-journey.mjs'

// Runs the release journey against a running `docker compose` stack through the public web port,
// recreating the API container as its restart. Run it only against a disposable stack.

function compose(...args) {
  const result = spawnSync('docker', ['compose', ...args], { encoding: 'utf8' })
  if (result.error) throw result.error
  return { status: result.status, output: `${result.stdout}\n${result.stderr}` }
}

await runSmokeJourney({
  baseUrl: process.env.CAPACITYLENS_SMOKE_URL ?? 'http://127.0.0.1:8080',
  ace: (...args) => compose('exec', '-T', 'capacitylens', 'node', 'ace.js', ...args),
  restart() {
    const recreate = ['up', '--detach', '--no-deps', '--force-recreate', '--wait']
    const recreated = compose(...recreate, '--wait-timeout', '120', 'capacitylens')
    assert.equal(recreated.status, 0, recreated.output)
  },
})
console.log(
  'Docker smoke: first identity, company setup, a booking, persistence and per-client limits passed.'
)
