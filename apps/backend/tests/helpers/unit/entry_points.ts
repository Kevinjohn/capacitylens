import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const unsettledStartModule = fileURLToPath(
  new URL('../../../bin/unsettled_start.ts', import.meta.url)
)

/** Runs an entry point whose start is the given promise expression, in its own process. */
export function runUnsettledEntry(start: string) {
  const source = `import { failUnsettledStart } from ${JSON.stringify(unsettledStartModule)};
void failUnsettledStart(${start}, 'The probe');`
  return spawnSync(
    process.execPath,
    ['--import=@poppinss/ts-exec', '--input-type=module', '--eval', source],
    { cwd: process.cwd(), encoding: 'utf8', timeout: 20000, killSignal: 'SIGKILL' }
  )
}
