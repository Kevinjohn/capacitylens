import 'reflect-metadata'
import { basename, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Ignitor } from '@adonisjs/core/ignitor'
import { AccountKit } from '@kevinjohn/adonisjs-account-kit'

const appRoot = new URL('../', import.meta.url)
const appRootPath = fileURLToPath(appRoot)
const importer = (filePath) => {
  if (filePath.startsWith('./') || filePath.startsWith('../'))
    return import(new URL(filePath, appRoot).href)
  return import(filePath)
}

const email = process.argv[2]
const database = process.env.CAPACITYLENS_DB ?? ''
const isWorkerDatabase =
  /^e2e-worker-\d+-[a-f0-9-]{36}\.db$/.test(basename(database)) &&
  resolve(appRootPath, database, '..') === resolve(appRootPath, 'tmp')
if (
  process.env.NODE_ENV !== 'development' ||
  !isWorkerDatabase ||
  !email?.endsWith('@capacitylens.dev')
) {
  console.error('The reset-link fixture requires a disposable E2E worker environment.')
  process.exit(1)
}

const ignitor = new Ignitor(appRoot, { importer }).tap((app) => {
  app.booting(async () => {
    await import('#start/env')
  })
})
const app = ignitor.createApp('console')
let initialized = false

try {
  await app.init()
  initialized = true
  await app.boot()
  const accountKit = await app.container.make(AccountKit)
  const result = await accountKit.operator.resetLink({ email, deliver: 'print' })
  if (!result.url) throw new Error()
  process.stdout.write(JSON.stringify({ url: result.url }))
} catch {
  console.error('The E2E reset-link fixture failed.')
  process.exitCode = 1
} finally {
  if (initialized) {
    try {
      await app.terminate()
    } catch {
      console.error('The E2E reset-link fixture did not shut down cleanly.')
      process.exitCode = 1
    }
  }
}
