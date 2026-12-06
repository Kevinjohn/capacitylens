import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))

test('frontend checks wait for the backend build their route types come from', () => {
  // The frontend links the backend with link:, which turbo does not count as a workspace
  // dependency, so turbo.json must name the edge or a cached frontend result survives backend edits.
  const plan = JSON.parse(
    execFileSync('pnpm', ['exec', 'turbo', 'run', 'typecheck', 'lint', 'test', '--dry=json'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, TURBO_TELEMETRY_DISABLED: '1' },
    })
  )
  for (const task of ['typecheck', 'lint', 'test']) {
    const entry = plan.tasks.find(({ taskId }) => taskId === `@capacitylens/frontend#${task}`)
    assert.ok(entry, `frontend ${task} is planned`)
    assert.ok(
      entry.dependencies.includes('@capacitylens/backend#build'),
      `frontend ${task} depends on the backend build`
    )
  }
})

test('frontend checks read client declarations built after the backend codegen', () => {
  // The frontend's typed checks read the declarations tsconfig.client.json emits. Turbo replays a
  // cached frontend check without writing them, so a cached task must own them, and that task must
  // wait for the backend build, which rewrites the .adonisjs/server files it compiles.
  const plan = JSON.parse(
    execFileSync('pnpm', ['exec', 'turbo', 'run', 'typecheck', 'lint', '--dry=json'], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, TURBO_TELEMETRY_DISABLED: '1' },
    })
  )
  const find = (taskId) => plan.tasks.find((entry) => entry.taskId === taskId)
  const client = find('@capacitylens/backend#typecheck:client')
  assert.ok(client, 'backend client declarations are planned')
  assert.ok(
    client.dependencies.includes('@capacitylens/backend#build'),
    'client declarations wait for the backend build'
  )
  assert.ok(
    client.outputs.includes('node_modules/.cache/capacitylens-client-types/**'),
    'client declarations are cached outputs'
  )
  for (const task of ['typecheck', 'lint']) {
    assert.ok(
      find(`@capacitylens/frontend#${task}`).dependencies.includes(
        '@capacitylens/backend#typecheck:client'
      ),
      `frontend ${task} depends on the client declarations`
    )
  }
})
