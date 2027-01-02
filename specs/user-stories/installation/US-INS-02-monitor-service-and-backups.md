# US-INS-02 — Monitor service and backup health

As a hosting operator, I want to monitor process and database readiness separately from backups so that I can detect service failures and confirm recovery points exist.

**Status:** Operator
**Access:** Hosting operator or monitoring service reaching the public application through its trusted proxy. The health routes do not require a signed-in account.
**Entry:** `GET /health/live`, `GET /health/ready`, service logs and the configured backup directory
**Documentation:** [Monitoring](../../docs/self-hosting/monitoring.md); [Backups and restore](../../docs/self-hosting/backups-and-restore.md#scheduled-and-manual-bundles)
**Source:** [health.ts](../../../apps/backend/start/routes/health.ts); [health_checks_controller.ts](../../../apps/backend/app/controllers/health_checks_controller.ts)
**Coverage:** [http_contract.spec.ts](../../../apps/backend/tests/functional/http_contract.spec.ts); [backup_diagnostics.spec.ts](../../../apps/backend/tests/functional/backup_diagnostics.spec.ts); [upgrade_command.spec.ts](../../../apps/backend/tests/unit/upgrade_command.spec.ts)

## Acceptance criteria

- `GET /health/live` returns HTTP 200 with `{ "ok": true }` when the process can answer. It does not use SQLite or check backups.
- `GET /health/ready` returns HTTP 200 when a database query succeeds and the migration-journal result recorded at boot is healthy. It returns HTTP 503 when either check fails. The response omits database paths and schema details; failure reasons are in the server log. A prepared database with no company is ready, so this check does not prove first-company setup or a usable company.
- In production the service refuses to start until `app:upgrade` has recorded every shipped migration in the configured database. The startup error says to check `CAPACITYLENS_DB` and run `app:upgrade`; the service never migrates by itself.
- Readiness does not report backup health. When backups are configured, inspect the service logs and confirm a recent completed verified bundle in the backup directory separately. A healthy readiness response does not establish that a recovery point exists.
- With a local backup directory configured, the server creates a backup at web-service startup and every 24 hours while running. A backup failure is logged. After a successful backup, retention pruning runs separately; a pruning failure is logged and does not invalidate the completed backup.
- Investigate an unreachable liveness endpoint as a process or network failure, a failing readiness endpoint as a database or migration issue, and backup failures through logs, disk space, directory permissions and completed bundles. See [incident guidance](../../docs/self-hosting/incidents.md).
- Probes carry no credentials, ignore any session cookie, never set one and should not expose diagnostic internals publicly.

## User flow

```mermaid
flowchart TD
  monitor["Configure monitoring through the trusted proxy"] --> live["Request GET /health/live"]
  live -->|HTTP 200| process["Process answers HTTP"]
  live -->|Unreachable or failed| processIssue["Investigate process, proxy or network"]
  monitor --> ready["Request GET /health/ready"]
  ready -->|HTTP 200| database["Database and recorded migration check are healthy"]
  ready -->|HTTP 503 or unreachable| databaseIssue["Inspect service logs and investigate database or startup"]
  process --> backups["Check backup logs and recent completed bundle separately"]
  database --> backups
  backups -->|Missing or failed| backupIssue["Check backup configuration, permissions, disk space and bundle integrity"]
  backups -->|Recent verified bundle| recovery["Recovery point is available for operator restore procedures"]
```
