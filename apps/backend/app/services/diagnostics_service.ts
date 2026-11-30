import { inject } from '@adonisjs/core'
import { isOwnerOrAdmin } from '@capacitylens/shared/domain/access'
import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { BackupArchive } from '@kevinjohn/adonisjs-sqlite-backup'
import DiagnosticsUnavailableException from '#exceptions/diagnostics_unavailable_exception'
import { SchemaIntegrityService } from '#services/schema_integrity_service'
import { AuthorizationService } from '#services/auth/authorization_service'

/** Server diagnostics and who may read them. */
@inject()
export class DiagnosticsService {
  #authorization: AuthorizationService
  #schemaIntegrity: SchemaIntegrityService

  constructor(authorization: AuthorizationService, schemaIntegrity: SchemaIntegrityService) {
    this.#authorization = authorization
    this.#schemaIntegrity = schemaIntegrity
  }

  /** Release level and backup timing are administration facts: Owners and Admins only. */
  async isOwnerOrAdminOfAnyCompany(userId: string, trx: TransactionClientContract) {
    for (const companyId of await this.#authorization.listActiveCompanyIds(userId, trx)) {
      const role = await this.#authorization.getActiveCompanyRole(userId, companyId, trx)
      if (isOwnerOrAdmin(role)) return true
    }
    return false
  }

  /**
   * Reads database, schema and backup state. When the database cannot be read, the cause is logged
   * and `DiagnosticsUnavailableException` is thrown. `backupDir` is absent when backups are not
   * configured.
   */
  async readServerDiagnostics(
    database: Pick<typeof db, 'from'>,
    backupDir?: string,
    requestLogger: Pick<typeof logger, 'warn'> = logger
  ) {
    try {
      return await this.#readServerState(database, backupDir, requestLogger)
    } catch (error) {
      // The `err` serializer logs the error's class, never its message, which can carry a database path.
      requestLogger.warn({ err: error }, 'Diagnostics could not read database state')
      throw new DiagnosticsUnavailableException()
    }
  }

  async #readServerState(
    database: Pick<typeof db, 'from'>,
    backupDir: string | undefined,
    requestLogger: Pick<typeof logger, 'warn'>
  ) {
    // The database must answer and have recorded every migration this release ships.
    await db.rawQuery('select 1')
    await this.#schemaIntegrity.assertSchemaIntegrity()
    const lastMigration = await database
      .from('adonis_schema')
      .select('name')
      .orderBy('id', 'desc')
      .first()
    let newestBackupAt: string | null = null
    if (backupDir) {
      try {
        const times = new BackupArchive(backupDir)
          .list()
          .map((bundle) => Date.parse(bundle.createdAt))
        newestBackupAt = times.length ? new Date(Math.max(...times)).toISOString() : null
      } catch {
        requestLogger.warn('Diagnostics could not inspect completed backups')
      }
    }
    return {
      server: {
        connectivity: 'ok',
        database: { status: 'ok' },
        schema: { migration: lastMigration?.name ?? null },
        backup: { newestBackupAt },
      },
    }
  }
}
