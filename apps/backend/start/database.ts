import app from '@adonisjs/core/services/app'
import type { ApplicationService } from '@adonisjs/core/types'
import db from '@adonisjs/lucid/services/db'
import { SchemaIntegrityService } from '#services/schema_integrity_service'
import { DevelopmentBootstrapService } from '#services/development_bootstrap_service'

/**
 * Checks the database schema against the migrations this build ships, and creates the development
 * bootstrap credential when it is configured. A database with no tables yet is left alone. The
 * production settings the server refuses are checked with the environment in `start/env.ts`.
 */
export async function prepareDatabase(application: ApplicationService) {
  const rows = await db
    .from('sqlite_master')
    .where({ type: 'table', name: 'companies' })
    .select('name')
  if (rows.length === 0) return
  const schemaIntegrity = await application.container.make(SchemaIntegrityService)
  await schemaIntegrity.rememberSchemaIntegrity()
  const developmentBootstrap = await application.container.make(DevelopmentBootstrapService)
  await developmentBootstrap.bootstrapDevelopmentCredential()
}

// Code generation warms a web app without serving requests or closing database pools. Console
// commands are left out in `adonisrc.ts`.
if (app.getMode() !== 'warmup') await prepareDatabase(app)
