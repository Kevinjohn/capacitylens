# US-INS-05 — Create and verify a recovery bundle

As a hosting operator, I want to create and verify a database backup so that I can rely on a recovery point before maintenance or recovery.

**Status:** Operator
**Access:** Hosting operator running commands as the service user with the service environment.
**Entry:** `db:backup create`, `db:backup list`, `db:backup verify`
**Documentation:** [Scheduled and manual bundles](../../docs/self-hosting/backups-and-restore.md#scheduled-and-manual-bundles)
**Source:** [BackupProvider](../../../apps/backend/providers/backup_provider.ts); [backup registration](../../../apps/backend/adonisrc.ts); [DbBackup.run v0.11.3](https://github.com/Kevinjohn/oss-adonisjs-sqlite-backup/blob/v0.11.3/commands/db_backup.ts)

## Acceptance criteria

| Input                | Control                                     | Required/default/conditions                                                                                                           |
| -------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `operation`          | Required positional argument to `db:backup` | `create`, `list` or `verify` for this story.                                                                                          |
| `--bundle <name>`    | String flag                                 | Optional for `verify`; omission selects the newest READY bundle. Not accepted by `create` or `list`.                                  |
| `--directory <path>` | String flag                                 | Optional for `list` and `verify`; omission uses the configured root. Not accepted by `create`, which always uses the configured root. |

- Manual commands run with the same private environment and service user as the service. `db:backup create` writes to the configured backup root and may run online; confirm the local backup storage is mounted first.
- A completed recovery point is a READY bundle whose database integrity, foreign keys and migration journal were checked and whose manifest records size and SHA-256. Use `db:backup list` and `db:backup verify --bundle <name>` to identify and check the intended bundle. `--directory <path>` lets list and verify inspect another backup root.
- Manual create does not prune. Run [the separate prune action](US-INS-11-prune-backups.md) when retention is needed. Scheduled startup/daily creation is separate and prunes cooperatively only after successful creation.
- A manual create failure does not prune existing recovery points. For scheduled creation, a later retention failure is reported separately and does not invalidate the new READY bundle. An interrupted bundle without READY is not a recovery point.
- Readiness does not report backup health. Check command output/logs and the completed verified bundle independently.

## User flow

```mermaid
flowchart TD
  operator["Run db:backup create as service user"] -->|Created| created["Manual command returns without retention pruning"]
  created --> list["List bundles and select the intended recovery point"]
  list --> verify["Run db:backup verify --bundle <name>"]
  verify -->|Verified READY bundle| point["Retain the bundle as a recovery point"]
  verify -->|Refused or invalid| investigate["Inspect error, storage, permissions and bundle; do not rely on it"]
  operator -->|Create failed| preserve["Keep existing bundles; investigate create failure"]
```

## Code flow

```mermaid
flowchart TD
  manual["DbBackup.run dispatches create"] --> create["backup.create writes an online bundle in configured root"]
  create -->|Create fails| failed["Command reports failure; no prune is run"]
  create -->|Bundle created and verified| ready["READY bundle returned"]
  ready --> manualDone["Manual command returns without retention pruning"]
  scheduled["BackupProvider starts runBackup at startup and daily"] --> scheduledCreate["Create one bundle; overlapping run is skipped"]
  scheduledCreate -->|Create fails| scheduledFailed["Log backup failure; do not prune"]
  scheduledCreate -->|Created| prune["Request cooperative prune"]
  prune -->|Prune fails| retained["Log retention failure; created bundle remains successful"]
  prune -->|Prune succeeds| done["Retention completes"]
  inspect["DbBackup.run calls backup.list or backup.verify with selected bundle and directory"] --> evidence["Confirm READY bundle integrity separately from readiness probe"]
```

**Code references:** [Backup guide](../../docs/self-hosting/backups-and-restore.md#scheduled-and-manual-bundles) · [BackupProvider](../../../apps/backend/providers/backup_provider.ts#L47) · [runBackup](../../../apps/backend/providers/backup_provider.ts#L93) · [DbBackup.run v0.11.3](https://github.com/Kevinjohn/oss-adonisjs-sqlite-backup/blob/v0.11.3/commands/db_backup.ts) · [Monitoring](US-INS-02-monitor-service-and-backups.md) · [Package command registration](../../../apps/backend/adonisrc.ts#L32)
