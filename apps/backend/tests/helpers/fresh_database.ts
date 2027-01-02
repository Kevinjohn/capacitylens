import ace from '@adonisjs/core/services/ace'
import { SchemaIntegrityService } from '#services/schema_integrity_service'

/**
 * Give a suite a newly migrated database. Migrations are forward-only, so this wipes and re-runs
 * them like `migration:fresh`, which cannot skip schema-class generation. Recording
 * the schema check stands in for the restart that follows a migration, so readiness answers 200.
 */
export async function freshDatabase() {
  for (const [name, args] of [
    ['db:wipe', ['--force']],
    ['migration:run', ['--force', '--compact-output', '--no-schema-generate']],
  ] as const) {
    const command = await ace.exec(name, [...args])
    if (command.exitCode) throw command.error ?? new Error(`"${name}" failed`)
  }
  await new SchemaIntegrityService().rememberSchemaIntegrity()
}
