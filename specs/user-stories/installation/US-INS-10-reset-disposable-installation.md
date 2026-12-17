# US-INS-10 — Replace a disposable installation

As a hosting operator, I want to replace a disposable installation with a fresh database so that I can reset it while retaining recovery copies of the old state.

**Status:** Operator
**Access:** Hosting operator on a non-production disposable installation who asserts that the service is stopped; the operator database guard requires an existing on-disk database and takes SQLite's exclusive lock, but does not inspect process liveness.
**Entry:** `app:reset <new-database-path> --confirm-server-stopped --disposable`
**Documentation:** [Replace an installation](../../docs/self-hosting/backups-and-restore.md#replace-an-installation)
**Source:** [app_reset.ts](../../../apps/backend/commands/app_reset.ts); [InstallationResetService](../../../apps/backend/app/services/operator/installation_reset_service.ts)

## Acceptance criteria

- Run `app:reset` with a required new database path, `--confirm-server-stopped` and `--disposable`. The command refuses production, missing disposable confirmation, an invalid operator database configuration, the current database path, or a destination or sidecar that already exists. It does not detect whether another process is alive; an incompatible SQLite lock can make the operation fail.
- The confirmation flag is operator assertion. `OperatorDatabase.databasePath` also requires the configured single-connection SQLite pool and an existing on-disk database; `OperatorDatabase.run` takes SQLite's exclusive lock and closes managed connections. It does not inspect process liveness.
- On success, the service verifies the current schema, reserves the new path, creates a verified backup and archives the original database and sidecars before initializing the new database. Reset archives are not managed by scheduled retention. Update `CAPACITYLENS_DB` only after success.
- If any stage fails, preserve the original source or archive, any verified backup and the partial destination named by the command. Do not retry over those paths; investigate and choose a new destination when retrying is safe.
- The command is not an in-place data wipe. The new database is empty of company access; set up its Owner and company through the installation flow.

## User flow

```mermaid
flowchart TD
  stop["Stop disposable service"] --> run["Run app:reset with new unused path and both confirmation flags"]
  run -->|Production or guard refusal| refuse["Read the refusal and keep the original database"]
  run -->|Backup/archive/initialization fails| preserve["Keep the source or archive, any completed backup and the partial destination"]
  run -->|Success| switch["Point CAPACITYLENS_DB at new path and start service"]
  switch --> setup["Complete normal Owner and company setup"]
```

## Code flow

```mermaid
flowchart TD
  command["AppReset accepts newDatabasePath, --confirm-server-stopped and --disposable"] --> guard["InstallationResetService rejects production or missing disposable flag"]
  guard -->|Refused| fail["Report refusal without reset"]
  guard --> source["OperatorDatabase checks operator confirmation, configured SQLite pool and on-disk source; validate distinct unused destination and sidecars"]
  source -->|Invalid| fail
  source --> serialize["OperatorDatabase.run takes exclusive SQLite lock and closes managed connections; assert current schema"]
  serialize -->|Lock or schema refused| fail
  serialize -->|Lock or schema refused| fail
  serialize --> reserve["Reserve destination; create verified bundle and archive original database/sidecars"]
  reserve -->|Failure| retain["Preserve reported paths, including any verified bundle and partial destination"]
  reserve -->|Archived| migrate["Spawn app:upgrade against new database with backup scheduling disabled"]
  migrate -->|Failure| retain
  migrate -->|Success| result["Return new database and recovery paths; operator switches service configuration"]
```

**Code references:** [Command](../../../apps/backend/commands/app_reset.ts#L8) · [InstallationResetService](../../../apps/backend/app/services/operator/installation_reset_service.ts#L48) · [OperatorDatabase in SQLite Backup v0.11.3](https://github.com/Kevinjohn/oss-adonisjs-sqlite-backup/blob/v0.11.3/src/operator.ts#L65) · [Reset guide](../../docs/self-hosting/backups-and-restore.md#replace-an-installation)
