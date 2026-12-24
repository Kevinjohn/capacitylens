import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  assertSupportedNodeVersion,
  isSupportedNodeVersion,
} from '../../apps/backend/bin/node_version.ts'

test('runtime boundaries reject unsupported versions before application startup', () => {
  for (const version of [
    '20.19.0',
    '22.14.0',
    '23.9.0',
    '24.0.0',
    '24.10.0',
    '24.11.0',
    '24.11.1-rc.1',
    'invalid',
  ]) {
    assert.equal(isSupportedNodeVersion(version), false, version)
    assert.throws(() => assertSupportedNodeVersion(version), /CapacityLens requires Node/)
  }
  for (const version of ['24.11.1', '24.12.0', '24.19.0', '25.0.0', '26.0.0', '26.10.0']) {
    assert.equal(isSupportedNodeVersion(version), true, version)
    assert.doesNotThrow(() => assertSupportedNodeVersion(version))
  }
})

test('a source install refuses a Node release that cannot start the demo', () => {
  // pnpm checks the engine range against this setting, so no old Node is needed.
  const result = spawnSync(
    'pnpm',
    [
      'install',
      '--frozen-lockfile',
      '--lockfile-only',
      '--offline',
      '--config.node-version=24.11.0',
    ],
    {
      cwd: fileURLToPath(new URL('../../', import.meta.url)),
      encoding: 'utf8',
      timeout: 60_000,
    }
  )
  assert.equal(result.status, 1, result.stdout + result.stderr)
  assert.match(result.stdout + result.stderr, /Expected version: >=24\.11\.1/)
})

// A preload reports an unsupported Node to the entry point under test, so the refusal runs on a supported runtime.
const reportUnsupportedNode = `data:text/javascript,${encodeURIComponent(
  "Object.defineProperty(process, 'versions', { value: { ...process.versions, node: '23.9.0' } });"
)}`

test('the port lane launcher refuses an unsupported runtime before starting its command', () => {
  const result = spawnSync(
    process.execPath,
    [
      '--import',
      reportUnsupportedNode,
      fileURLToPath(new URL('../dev/with-lane.mjs', import.meta.url)),
      process.execPath,
      '-e',
      "console.log('command ran')",
    ],
    { encoding: 'utf8', timeout: 60_000 }
  )
  assert.equal(result.status, 1)
  assert.match(result.stderr, /CapacityLens requires Node .*found Node 23\.9\.0/)
  assert.doesNotMatch(result.stdout, /command ran/)
})

test('the backend test entry refuses an unsupported runtime before booting the application', () => {
  const result = spawnSync(
    process.execPath,
    [
      '--import',
      '@poppinss/ts-exec',
      '--import',
      reportUnsupportedNode,
      'bin/test.ts',
      '--files',
      'no-such-spec',
    ],
    {
      cwd: fileURLToPath(new URL('../../apps/backend/', import.meta.url)),
      encoding: 'utf8',
      timeout: 120_000,
    }
  )
  assert.equal(result.status, 1)
  assert.match(result.stderr, /CapacityLens requires Node .*found Node 23\.9\.0/)
  assert.doesNotMatch(result.stdout + result.stderr, /booting application/)
})

test('codegen succeeds without runtime environment secrets', () => {
  const result = spawnSync(process.execPath, ['ace.js', 'codegen'], {
    cwd: fileURLToPath(new URL('../../apps/backend/', import.meta.url)),
    env: {
      PATH: process.env.PATH ?? '',
      HOME: process.env.HOME ?? '',
    },
    encoding: 'utf8',
    timeout: 120_000,
  })
  assert.equal(result.status, 0, result.stdout + result.stderr)
})
