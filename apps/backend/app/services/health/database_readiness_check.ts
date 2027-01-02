import { BaseCheck, Result } from '@adonisjs/core/health'
import type { HealthCheckResult } from '@adonisjs/core/types/health'
import type { SchemaIntegrityService } from '#services/schema_integrity_service'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import SchemaDriftException from '#exceptions/schema_drift_exception'

/**
 * Checks connectivity and the schema check boot recorded, without exposing failure details. A
 * database boot did not check is not ready.
 */
export class DatabaseReadinessCheck extends BaseCheck {
  name = 'Database health check (sqlite)'
  #schemaIntegrity: SchemaIntegrityService

  constructor(schemaIntegrity: SchemaIntegrityService) {
    super()
    this.#schemaIntegrity = schemaIntegrity
  }

  async run(): Promise<HealthCheckResult> {
    try {
      await db.rawQuery('select 1')
      const schema = this.#schemaIntegrity.readSchemaIntegrity()
      if (schema.kind === 'drift') throw schema.error
      if (schema.kind === 'unchecked') {
        throw new SchemaDriftException('the migration record was not checked at start-up')
      }
      return Result.ok('Database and schema are ready')
    } catch (error) {
      // The public readiness report must not expose database paths or schema details, so the
      // operator log carries the reason: drift messages name only migration files.
      logger.error(
        error instanceof SchemaDriftException
          ? { err: error, reason: error.message }
          : { err: error },
        'Database readiness check failed'
      )
      return Result.failed('Database readiness check failed')
    }
  }
}
