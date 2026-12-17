# US-INS-23 — Roll back a supported release

As a hosting operator, I want to return to the previous working release while keeping the upgraded database available for investigation.

**Status:** Operator
**Access:** Hosting operator with the earlier build, service configuration and a verified pre-upgrade backup if migrations ran.
**Entry:** Stop the service after an unsuccessful stable upgrade or release check.
**Documentation:** [Roll back](../../docs/self-hosting/upgrades.md#roll-back) · [Upgrade incidents](../../docs/self-hosting/incidents.md#an-upgrade-failed)
**Source:** [Upgrade command](../../../apps/backend/commands/app_upgrade.ts) · [Migration journal check](../../../apps/backend/app/services/schema_integrity_service.ts)

## Acceptance criteria

- Preserve the upgraded database and recovery files. Confirm which tag ran previously and whether the upgrade changed the schema. This procedure applies to supported stable upgrades. Keep an earlier beta installation separate when [moving beta planning](US-INS-03-restore-beta-planning.md).
- If migrations ran, [stage the verified pre-upgrade bundle](US-INS-06-restore-backup.md) at a new path. Pass `--directory <path>` to both `db:backup list` and `db:backup restore-prepare`. Use the `pre-migration` subdirectory of the configured backup directory, or the original database path with `.backups` appended if no directory was configured. Select the bundle from this upgrade explicitly with `--bundle <name>` when staging.
- The copy represents the data at backup time. Do not expect changes made after that point to appear in the copy. There is no down migration.
- For an existing database, a readable journal and a non-empty Lucid migration list with no pending entries let the upgrade skip its backup. The previous tag can use the unchanged database. A missing bundle alone does not establish that no migrations ran.
- If the database state is uncertain or the required restore fails, leave the service stopped and investigate. Otherwise stage the previous verified release or rebuild its tag, select the compatible database with **CAPACITYLENS_DB**, and check readiness, sign-in, reads, writes and backups before retiring recovery files.

## User flow

```mermaid
flowchart TD
  stop["Stop the service and preserve the database"] --> schema{"Did migrations run?"}
  schema -->|Yes| stage["Locate this upgrade’s backup in the pre-migration directory and stage it separately"]
  stage -->|Failed| hold["Keep stopped and investigate"]
  schema -->|Uncertain| hold
  schema -->|Confirmed unchanged| keep["Keep the unchanged database"]
  keep --> build["Rebuild the previous release and select its database"]
  stage -->|Verified| build
  build --> check["Validate the database, start the service and check readiness"]
  check -->|Failed| hold
  check -->|Ready| verify["Check sign-in, reads, writes and backups"]
  verify -->|Failed| hold
  verify -->|Passed| done["Confirm recovery"]
```

## Code flow

```mermaid
flowchart TD
  prior["Earlier AppUpgrade.run delegated to db:upgrade"] --> result{"Operator checks migration outcome"}
  result -->|Migrations ran| restore["Use preMigrationBackupDirectory for both list and restore-prepare in US-INS-06"]
  result -->|Unknown| stop["Keep service stopped"]
  restore -->|Failed| stop
  restore -->|Staged| select["Operator selects the staged CAPACITYLENS_DB with the previous build"]
  result -->|Confirmed unchanged| same["Operator selects the unchanged database with the previous build"]
  select --> validate["Follow US-INS-04 through AppUpgrade.run and SchemaIntegrityService.assertSchemaIntegrity"]
  same --> validate
  validate -->|Failure| stop
  validate -->|Success| ready["Start service and follow US-INS-02 through HealthChecksController.ready"]
  ready -->|503 or unreachable| investigate["Stop and investigate"]
  ready -->|200| confirm["Operator verifies the restored service and backup health"]
```

**Code references:** [Backup root](https://github.com/Kevinjohn/oss-adonisjs-sqlite-backup/blob/v0.11.3/src/upgrade.ts) · [Backup decision](https://github.com/Kevinjohn/oss-adonisjs-sqlite-backup/blob/v0.11.3/commands/db_upgrade.ts) · [Upgrade command](../../../apps/backend/commands/app_upgrade.ts) · [Restore staging](US-INS-06-restore-backup.md#code-flow) · [Upgrade checks](US-INS-04-upgrade-release.md#code-flow) · [Migration journal](../../../apps/backend/app/services/schema_integrity_service.ts) · [Readiness and backups](US-INS-02-monitor-service-and-backups.md#code-flow) · [HealthChecksController](../../../apps/backend/app/controllers/health_checks_controller.ts)
