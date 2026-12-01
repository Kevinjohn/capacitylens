import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { SchemaIntegrityService } from '#services/schema_integrity_service'
import { DevelopmentBootstrapService } from '#services/development_bootstrap_service'

/**
 * Checks the database schema against the migrations this build ships, and creates the development
 * bootstrap credential when it is configured. The production settings it refuses are checked with
 * the environment in `start/env.ts`.
 */
export async function runStartupChecks() {
  const rows = await db
    .from('sqlite_master')
    .where({ type: 'table', name: 'companies' })
    .select('name')
  if (rows.length === 0) return
  const schemaIntegrity = await app.container.make(SchemaIntegrityService)
  await schemaIntegrity.rememberSchemaIntegrity()
  const developmentBootstrap = await app.container.make(DevelopmentBootstrapService)
  await developmentBootstrap.bootstrapDevelopmentCredential()
}

// Code generation warms a web app without serving requests or closing database pools.
if (app.getMode() !== 'warmup') await runStartupChecks()
