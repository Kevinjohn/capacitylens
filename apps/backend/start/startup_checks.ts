import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { SchemaIntegrityService } from '#services/schema_integrity_service'
import { DevelopmentBootstrapService } from '#services/development_bootstrap_service'

/** Refuses to serve production from a database `app:upgrade` has not prepared. */
async function requirePreparedDatabase(schemaIntegrity: SchemaIntegrityService) {
  try {
    await schemaIntegrity.rememberSchemaIntegrity()
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new Error(
      `The database is not ready to serve (${reason}). Check that CAPACITYLENS_DB names the ` +
        'intended database, then run `node ace.js app:upgrade` on it before starting the server.',
      { cause: error }
    )
  }
}

/**
 * Checks the database schema against the migrations this build ships, and creates the development
 * bootstrap credential when it is configured. Outside production an empty database skips both, so
 * the test run can boot before it migrates. The production settings it refuses are checked with the
 * environment in `start/env.ts`.
 */
export async function runStartupChecks() {
  const schemaIntegrity = await app.container.make(SchemaIntegrityService)
  if (app.inProduction) return requirePreparedDatabase(schemaIntegrity)
  const rows = await db
    .from('sqlite_master')
    .where({ type: 'table', name: 'companies' })
    .select('name')
  if (rows.length === 0) return
  await schemaIntegrity.rememberSchemaIntegrity()
  const developmentBootstrap = await app.container.make(DevelopmentBootstrapService)
  await developmentBootstrap.bootstrapDevelopmentCredential()
}

// Code generation warms a web app without serving requests or closing database pools.
if (app.getMode() !== 'warmup') await runStartupChecks()
