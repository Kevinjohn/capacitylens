import type { ApplicationService } from '@adonisjs/core/types'
import db from '@adonisjs/lucid/services/db'
import { SchemaIntegrityService } from '#services/schema_integrity_service'
import { DevelopmentBootstrapService } from '#services/development_bootstrap_service'

/**
 * Checks the database schema against the migrations this build ships, and creates the development
 * bootstrap credential when it is configured, as the server starts. The production settings it
 * refuses are checked with the environment in `start/env.ts`.
 */
export default class ConfigurationProvider {
  constructor(protected app: ApplicationService) {}

  async start() {
    // Code generation warms a web app without serving requests or closing database pools.
    if (this.app.getMode() === 'warmup') return
    // Console commands opt into application startup through their native startApp option.
    if (this.app.getEnvironment() === 'console') return
    const rows = await db
      .from('sqlite_master')
      .where({ type: 'table', name: 'companies' })
      .select('name')
    if (rows.length > 0) {
      const schemaIntegrity = await this.app.container.make(SchemaIntegrityService)
      await schemaIntegrity.rememberSchemaIntegrity()
      const developmentBootstrap = await this.app.container.make(DevelopmentBootstrapService)
      await developmentBootstrap.bootstrapDevelopmentCredential()
    }
  }
}
