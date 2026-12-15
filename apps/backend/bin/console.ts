/*
|--------------------------------------------------------------------------
| Ace entry point
|--------------------------------------------------------------------------
|
| The "console.ts" file is the entrypoint for booting the AdonisJS
| command-line framework and executing commands.
|
| Commands do not boot the application, unless the currently running command
| has "options.startApp" flag set to true.
|
*/

const { randomBytes } = await import('node:crypto')
const { assertSupportedNodeVersion } = await import('#bin/node_version')
assertSupportedNodeVersion()
const { failUnsettledStart } = await import('#bin/unsettled_start')

await import('reflect-metadata')
const { Ignitor, prettyPrintError } = await import('@adonisjs/core/ignitor')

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

const start = new Ignitor(APP_ROOT, { importer: IMPORTER })
  .tap((app) => {
    app.booting(async () => {
      // Codegen warms up the router to emit static route types and never starts the server.
      if (app.getMode() === 'warmup') {
        process.env.NODE_ENV ||= 'development'
        process.env.HOST ||= '127.0.0.1'
        process.env.PORT ||= '0'
        process.env.LOG_LEVEL ||= 'silent'
        process.env.APP_KEY ||= randomBytes(24).toString('base64url')
        process.env.APP_URL ||=
          process.env.NODE_ENV === 'production' ? 'https://127.0.0.1' : 'http://127.0.0.1'
      }
      await import('#start/env')
    })
    app.listen('SIGTERM', () => app.terminate())
    app.listenIf(app.managedByPm2, 'SIGINT', () => app.terminate())
  })
  .ace()
  .handle(process.argv.slice(2))
  .catch((error) => {
    process.exitCode = 1
    prettyPrintError(error)
  })
void failUnsettledStart(start, 'The command')
