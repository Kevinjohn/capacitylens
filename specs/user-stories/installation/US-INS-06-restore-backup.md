# US-INS-06 — Stage and restore a verified database bundle

As a hosting operator, I want to stage a verified database bundle and adopt it after validation so that I can recover the service while retaining the current database for investigation.

**Status:** Operator
**Access:** Hosting operator with the service stopped and access to backup storage, database configuration and a compatible release.
**Entry:** `db:backup list` → `db:backup restore-prepare` → configured database path → `app:upgrade`
**Documentation:** [Restore a bundle](../../docs/self-hosting/backups-and-restore.md#restore-a-bundle)
**Source:** [BackupProvider](../../../apps/backend/providers/backup_provider.ts); [app_upgrade.ts](../../../apps/backend/commands/app_upgrade.ts); [health.ts](../../../apps/backend/start/routes/health.ts); [DbBackup.run v0.11.3](https://github.com/Kevinjohn/oss-adonisjs-sqlite-backup/blob/v0.11.3/commands/db_backup.ts)

## Acceptance criteria

| Input                | Control                                     | Required/default/conditions                            |
| -------------------- | ------------------------------------------- | ------------------------------------------------------ |
| `operation`          | Required positional argument to `db:backup` | `restore-prepare`.                                     |
| `--bundle <name>`    | String flag                                 | Optional; omission selects the newest READY bundle.    |
| `--target <path>`    | String flag                                 | Required and must name a new path for the staged copy. |
| `--directory <path>` | String flag                                 | Optional; omission uses the configured backup root.    |

- Stop the service and keep it stopped during staging and validation. Choose a bundle with `db:backup list`, then run `db:backup restore-prepare --bundle <name> --target <new-path>`; `--directory <path>` is optional for list and restore preparation. The target must be new, outside the live database and backup root, and have no existing SQLite sidecars. Restore preparation verifies a staged copy and never replaces the live database.
- Point `CAPACITYLENS_DB` at the staged path and run `app:upgrade` with a release compatible with the restored schema. An empty database needs no pre-upgrade backup. For an existing database, the [upgrade checks](US-INS-04-upgrade-release.md) skip backup only with a migration journal and a non-empty list containing no pending entries. Earlier beta/alpha databases cannot be upgraded in place; do not use a newer beta against an older beta database. Use [fresh install and beta JSON restore](US-INS-03-restore-beta-planning.md) instead.
- Start the service only after the upgrade succeeds. Check `/health/ready`, verify the expected company and data, and retain the original database, selected bundle and prior environment until acceptance.
- If staging or migration fails, keep the service stopped. If the check after startup fails, stop it again. Restore the previous environment setting, retain all recovery files and investigate. Do not edit database files or migration journals by hand.

## User flow

```mermaid
flowchart TD
  stop["Stop service and keep it stopped"] --> choose["List bundles and choose recovery point"]
  choose --> stage["Restore-prepare into a new unused path"]
  stage -->|Refused or failed| preserve["Keep original database and recovery files; investigate"]
  stage -->|Verified copy| config["Point CAPACITYLENS_DB at staged copy"]
  config --> upgrade["Run app:upgrade with a compatible release"]
  upgrade -->|Failure| preserve
  upgrade -->|Success| start["Start service and check readiness"]
  start -->|Ready and expected data present| accepted["Accept restore; retain original and bundle until verified"]
  start -->|Not ready or wrong data| stopAgain["Stop the service again before changing configuration or retrying"]
  stopAgain --> preserve
```
