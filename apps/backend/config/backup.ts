import env from '#start/env'
import { defineConfig, type BackupConfig } from '@kevinjohn/adonisjs-sqlite-backup'
export type { BackupConfig } from '@kevinjohn/adonisjs-sqlite-backup'

/**
 * The operator's backup settings: no folder turns scheduled backups off, and retention keeps 48
 * completed bundles unless `keep` says otherwise. `start/env.ts` has already bounded `keep`.
 */
export function buildBackupConfig(settings: { directory?: string; keep?: number }): BackupConfig {
  if (!settings.directory) return defineConfig({ directory: settings.directory })
  return defineConfig({ directory: settings.directory, keep: settings.keep ?? 48 })
}

/** Include the configured path in a fatal startup diagnostic. */
export function formatBackupStartupFailure(dir: string, error: unknown): string {
  const detail = error instanceof Error ? error.message : String(error)
  return `CAPACITYLENS_BACKUP_DIR=${JSON.stringify(dir)} could not be initialized: ${detail}. Fix the path and permissions, or set CAPACITYLENS_BACKUP_DIR= to disable scheduled backups.`
}

export default buildBackupConfig({
  directory: env.get('CAPACITYLENS_BACKUP_DIR'),
  keep: env.get('CAPACITYLENS_BACKUP_KEEP'),
})
