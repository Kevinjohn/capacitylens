# US-INS-11 — Prune old backup bundles

As a hosting operator, I want to remove old backup bundles under the configured retention policy so that backup storage stays manageable while the newest recovery points remain available.

**Status:** Operator
**Access:** Hosting operator running as the service user with the service environment.
**Entry:** `db:backup prune [--directory <path>] [--keep <count>]`
**Documentation:** [Scheduled and manual bundles](../../docs/self-hosting/backups-and-restore.md#scheduled-and-manual-bundles)
**Source:** [BackupProvider](../../../apps/backend/providers/backup_provider.ts); [backup registration](../../../apps/backend/adonisrc.ts); [DbBackup.run v0.11.3](https://github.com/Kevinjohn/oss-adonisjs-sqlite-backup/blob/v0.11.3/commands/db_backup.ts)

## Inputs

| Input                | Control                                  | Required/default/conditions                                                                                                                              |
| -------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `operation`          | Required positional `db:backup` argument | `prune`.                                                                                                                                                 |
| `--directory <path>` | String flag                              | Optional alternate root; omit to use configured root. Works when scheduled backups are disabled.                                                         |
| `--keep <count>`     | Integer flag                             | Optional, must be at least 1. Uses configured retention when set; otherwise the package default is 7. A configured backup directory supplies default 48. |

## Acceptance criteria

- Run `db:backup prune` explicitly as the service user against the configured root, or supply `--directory <path>` to select another root. `--keep <count>` overrides the configured retention count for this run and must be an integer of at least 1. When a backup directory is configured, its default keep count is 48; with no configured directory, an explicit `--directory` uses the package default 7 unless `--keep` is supplied.
- The command takes the backup-directory lock, verifies candidate bundles, keeps the newest verified READY bundles by name order and removes eligible older bundles and unfinished bundle directories. A verification-failed bundle is left untouched. Unrelated files, pre-migration bundles and reset archives are outside the selected root's bundle retention.
- Inspect the result and failures. The command can make partial progress and returns exit code 1 when any item fails. For an eligible old bundle it removes READY before deleting the directory; a failed removal can therefore leave an unpublished, partially deleted directory and the selected recovery point may no longer be usable. Newest verified bundles selected by `--keep` remain protected.
- Pruning is not implicit in manual create. A scheduled create prunes cooperatively only after a successful bundle, and a retention failure does not invalidate that bundle. An upgrade with no pending migrations creates no pre-migration bundle and does not invoke that backup/retention path.

## User flow

```mermaid
flowchart TD
  check["Inspect configured root and effective keep count"] --> prune["Run db:backup prune, optionally with --directory <path> and --keep <count>"]
  prune -->|Succeeded| kept["Keep newest READY bundles and remove eligible unfinished/older bundles"]
  prune -->|Any item failed| report["Read failures and exit code 1; partial progress may have occurred"]
  check -->|Need a recovery point first| create["Create and verify a bundle before pruning"]
```
