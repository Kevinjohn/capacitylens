# US-INS-02 — Monitor service and backup health

As a hosting operator, I want to monitor process and database readiness separately from backups so that I can detect service failures and confirm recovery points exist.

**Status:** Operator
**Access:** Hosting operator or monitoring service reaching the public application through its trusted proxy. The health routes do not require a signed-in account.
**Entry:** `GET /health/live`, `GET /health/ready`, service logs and the configured backup directory
**Documentation:** [Monitoring](../../docs/self-hosting/monitoring.md); [Backups and restore](../../docs/self-hosting/backups-and-restore.md#scheduled-and-manual-bundles)
**Source:** [health.ts](../../../apps/backend/start/routes/health.ts); [health_checks_controller.ts](../../../apps/backend/app/controllers/health_checks_controller.ts)
**Coverage:** [http_contract.spec.ts](../../../apps/backend/tests/functional/http_contract.spec.ts); [backup_diagnostics.spec.ts](../../../apps/backend/tests/functional/backup_diagnostics.spec.ts)

## Acceptance criteria

- `GET /health/live` returns HTTP 200 with `{ "ok": true }` when the process can answer. It does not check SQLite or backups.
- `GET /health/ready` returns HTTP 200 when a database query succeeds and the migration-journal result recorded at boot is healthy. It returns HTTP 503 when either check fails. The response omits database paths and schema details; failure reasons are in the server log. An empty database can be ready, so this check does not prove first-company setup or a usable company.
- Readiness does not report backup health. When backups are configured, inspect the service logs and confirm a recent completed verified bundle in the backup directory separately. A healthy readiness response does not establish that a recovery point exists.
- With a local backup directory configured, the server creates a backup at web-service startup and every 24 hours while running. A backup failure is logged. After a successful backup, retention pruning runs separately; a pruning failure is logged and does not invalidate the completed backup.
- Investigate an unreachable liveness endpoint as a process or network failure, a failing readiness endpoint as a database or migration issue, and backup failures through logs, disk space, directory permissions and completed bundles. See [incident guidance](../../docs/self-hosting/incidents.md).
- Probes carry no credentials and should not expose diagnostic internals publicly.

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

## Code flow

```mermaid
flowchart TD
  route["health.ts registers GET /health/live and GET /health/ready outside the versioned API"] --> live["HealthChecksController.live returns unwrapped {ok: true}"]
  route --> ready["HealthChecksController.ready runs registered healthChecks"]
  ready --> check["DatabaseReadinessCheck.run queries SQLite and reads boot-recorded SchemaIntegrityService outcome"]
  check -->|Query and recorded migration result healthy| ok["Return report with HTTP 200"]
  check -->|Query fails or recorded migration drift| failed["Log failure without public details; return report with HTTP 503"]
  configured["CAPACITYLENS_BACKUP_DIR configured"] --> scheduler["BackupProvider creates at startup and schedules daily runs"]
  scheduler --> create["runBackup creates and logs a verified bundle"]
  scheduler -->|Create fails| failedCreate["Scheduled run catch logs backup FAILED; operator investigates backup failure"]
  create --> prune["pruneCooperatively logs retention failures separately"]
  logs["Operator checks backup logs and verified READY bundles separately"] --> backup["Confirm recent backup or investigate failure"]
  ok -. "does not establish backup health" .-> logs
  failed -. "does not report backup outcome" .-> logs
  create -. "inspect separately" .-> logs
  prune -. "inspect separately" .-> logs
  failedCreate --> logs
```

**Code references:** [health.ts](../../../apps/backend/start/routes/health.ts#L6) · [HealthChecksController](../../../apps/backend/app/controllers/health_checks_controller.ts#L5) · [DatabaseReadinessCheck](../../../apps/backend/app/services/health/database_readiness_check.ts#L9) · [SchemaIntegrityService](../../../apps/backend/app/services/schema_integrity_service.ts#L69) · [BackupProvider](../../../apps/backend/providers/backup_provider.ts#L71) · [Monitoring guide](../../docs/self-hosting/monitoring.md)
