/*
|--------------------------------------------------------------------------
| HTTP server entrypoint
|--------------------------------------------------------------------------
|
| The "server.ts" file is the entrypoint for starting the AdonisJS HTTP
| server. Either you can run this file directly or use the "serve"
| command to run this file and monitor file changes
|
*/

const { assertSupportedNodeVersion } = await import('#bin/node_version')
assertSupportedNodeVersion()
const { failUnsettledStart } = await import('#bin/unsettled_start')

await import('reflect-metadata')
const { Ignitor, prettyPrintError } = await import('@adonisjs/core/ignitor')
const { createServer } = await import('node:http')
const { configureNodeServer } = await import('#start/resource_limits')

/**
 * URL to the application root. AdonisJS need it to resolve
 * paths to file and directories for scaffolding commands
 */
const APP_ROOT = new URL('../', import.meta.url)

/**
 * The importer is used to import files in context of the
 * application.
 */
const IMPORTER = (filePath: string) => {
  if (filePath.startsWith('./') || filePath.startsWith('../')) {
    return import(new URL(filePath, APP_ROOT).href)
  }
  return import(filePath)
}

let logConnectionDrop: (entry: Record<string, unknown>) => void = () => {}
let terminateApplication: (() => Promise<void>) | undefined

const start = new Ignitor(APP_ROOT, { importer: IMPORTER })
  .tap((app) => {
    terminateApplication = () => app.terminate()
    app.booting(async () => {
      await import('#start/env')
    })
    app.booted(async () => {
      const { default: logger } = await import('@adonisjs/core/services/logger')
      logConnectionDrop = (entry) => logger.warn(entry)
    })
    app.listen('SIGTERM', () => app.terminate())
    app.listenIf(app.managedByPm2, 'SIGINT', () => app.terminate())
  })
  .httpServer()
  .start((handler) => configureNodeServer(createServer(handler), logConnectionDrop))
  .catch(async (error) => {
    process.exitCode = 1
    prettyPrintError(error)
    await terminateApplication?.()
  })
void failUnsettledStart(start, 'The server')
