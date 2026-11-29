import { test } from '@japa/runner'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

test.group('unsettled start', () => {
  const unsettledStartModule = fileURLToPath(
    new URL('../../bin/unsettled_start.ts', import.meta.url)
  )

  /** Runs an entry point whose start is the given promise expression, in its own process. */
  function runUnsettledEntry(start: string) {
    const source = `import { failUnsettledStart } from ${JSON.stringify(unsettledStartModule)};
void failUnsettledStart(${start}, 'The probe');`
    return spawnSync(
      process.execPath,
      ['--import=@poppinss/ts-exec', '--input-type=module', '--eval', source],
      { cwd: process.cwd(), encoding: 'utf8', timeout: 20000, killSignal: 'SIGKILL' }
    )
  }

  test('a start that never settles ends the process with exit 1 and says why', ({ assert }) => {
    const result = runUnsettledEntry('new Promise(() => {})')
    assert.isNull(result.signal, result.stderr)
    assert.equal(result.status, 1, result.stderr)
    assert.include(result.stderr, 'The probe stopped before the application started')
  })

  test('a start that settles keeps its own exit code', ({ assert }) => {
    const result = runUnsettledEntry('Promise.resolve()')
    assert.isNull(result.signal, result.stderr)
    assert.equal(result.status, 0, result.stderr)
    assert.notInclude(result.stderr, 'stopped before the application started')
  })
})
