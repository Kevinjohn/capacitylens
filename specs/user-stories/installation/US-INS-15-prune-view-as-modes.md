# US-INS-15 — Prune expired View as member modes and events

As a hosting operator, I want to prune expired View as member modes and old mode events so that expired control state and events past retention are cleared.

**Status:** Operator
**Access:** Hosting operator or maintainer with the CapacityLens application environment and database access; command access is not checked against an in-app role.
**Entry:** From `apps/backend`, run `node ace masquerade:prune [--batch-size <count>]`.
**Documentation:** [Security hardening evidence](../../docs/security/owasp-asvs-5.0.0.md#security-hardening-amendment-2026-11-30) documents the package controls; no separate operator guide for this command exists.
**Source:** [Masquerade prune command v0.13.4](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.4/commands/prune.ts), [prune transitions v0.13.4](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.4/src/prune.ts)

## Acceptance criteria

| Input                  | Control     | Required/default/conditions                                                                                                                                                                |
| ---------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--batch-size <count>` | Number flag | Optional; defaults to 100 and must be an integer from 1 to 1,000. Limits rows or events per batch. Event-retention deletion runs up to 100 batches per pass; mode expiry checks one batch. |

- One pass first deletes events older than the configured retention, then transitions up to one batch of expired active modes to idle and records expiry. CapacityLens retains View as member events for 365 days and applies both operations across namespaces visible in the shared store.
- Event deletion runs in bounded passes. If the command reports that event retention remains, run it again. Expired-mode work is also bounded to one batch per pass; startup/hourly maintenance and another manual pass can handle later batches.
- The web server already runs `masquerade:prune` during startup and hourly outside tests. Failures are logged and retried on the next scheduled pass; run the command manually to perform an immediate maintenance pass or after a logged failure.
- A changed or renewed row or a compare-and-set conflict skips that row and continues. The pass also skips malformed candidates or stored rows, rows that have exhausted the revision range, and rows with an update timestamp in the future. After processing the other rows it reports those skips as a failure with progress. A store or transition exception can end the pass early with reported progress.
- A clean pass reports the numbers expired and deleted. A pass with no work is a no-op. On a failure, reported progress may already have committed; review current modes and event retention behavior before retrying. This command does not end an unexpired mode or restore a deleted event.

## User flow

```mermaid
flowchart TD
  Need["Need an immediate maintenance pass or saw a logged maintenance failure"] --> Run["Run masquerade:prune with the service environment"]
  Run -->|No eligible rows or events| Noop["See zero expired modes and deleted events"]
  Run -->|Pass completes| Result["Review expired-mode and deleted-event counts"]
  Result -->|Retention remains| Again["Run another pass to continue bounded event deletion"]
  Result -->|Expired modes exceed one batch| Later["Allow scheduled maintenance or run another pass"]
  Run -->|Malformed rows skipped or other failure| Review["Review status and logs; a committed part may remain"]
```

## Code flow

```mermaid
flowchart TD
  Schedule["MaintenanceProvider runs a prune pass at startup and hourly outside tests"] --> Service["StorageMaintenanceService.exec invokes masquerade:prune"]
  Manual["Operator invokes registered masquerade:prune with optional --batch-size"] --> Validate["PruneCommand defaults batchSize to 100 and validates 1..1000"]
  Service --> Validate
  Validate -->|Invalid| Refuse["Ace reports invalid arguments"]
  Validate -->|Valid| Config["Resolve CapacityLens config and shared Lucid control store"]
  Config -->|Unavailable| Error["Command reports prune phase, committed progress and safe cause; scheduled caller logs failure"]
  Config -->|Available| Events["pruneMasquerade deletes events older than now minus 365 days, up to 100 batches"]
  Events -->|Retention failure| Error
  Events -->|Retention not drained| Warn["Report remaining events for another pass"]
  Events -->|Retention drained| Expiry["Read one batch of expired active modes"]
  Warn --> Expiry
  Expiry -->|Read batch succeeds| Iterate{"More candidates in this batch?"}
  Expiry -->|Read batch failed| Error
  Iterate -->|Yes| Current["Validate candidate and read its current row"]
  Current -->|Moved or renewed| Iterate
  Current -->|Malformed, revision exhausted or update time in future| Skip["Record first skipped failure and continue"]
  Skip --> Iterate
  Current -->|Store read error| Error
  Current -->|Current row still expired| CAS["Compare-and-set idle row and expired event"]
  CAS -->|Conflict; skip this row| Iterate
  CAS -->|Committed; increment count| Iterate
  CAS -->|Failure or uncertain commit| Error
  Iterate -->|No; recorded skipped failure| Error
  Iterate -->|No; completed cleanly| Counts["Return committed counts"]
  Counts -->|Manual command| Print["Print expired and deleted counts"]
  Counts -->|Scheduled command| Exit["Return exit status; maintenance logs failure and retries next pass if needed"]
```

CapacityLens applies a 365-day event policy in [masquerade.ts](../../../apps/backend/config/masquerade.ts#L39) and invokes this same command in the [maintenance provider](../../../apps/backend/providers/maintenance_provider.ts#L37). The app configuration sets the shared Lucid store in [masquerade.ts](../../../apps/backend/config/masquerade.ts#L20), while the [native authority](../../../apps/backend/app/services/auth/masquerade_authority_service.ts#L14) names this installation’s namespace.

**Code references:** [Application command registration](../../../apps/backend/adonisrc.ts#L38) · [Maintenance provider](../../../apps/backend/providers/maintenance_provider.ts#L37) · [StorageMaintenanceService.pruneExpiredMasquerades](../../../apps/backend/app/services/storage_maintenance_service.ts#L71) · [Masquerade store](../../../apps/backend/config/masquerade.ts#L20) · [Event retention](../../../apps/backend/config/masquerade.ts#L39) · [Masquerade authority](../../../apps/backend/app/services/auth/masquerade_authority_service.ts#L14) · [Masquerade prune v0.13.4](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.4/commands/prune.ts) · [Prune transitions v0.13.4](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.4/src/prune.ts)
