# US-INS-15 — Prune expired View as member modes and events

As a hosting operator, I want to prune expired View as member modes and old mode events so that expired control state and events past retention are cleared.

**Status:** Operator
**Access:** Hosting operator or maintainer with the CapacityLens application environment and database access; command access is not checked against an in-app role.
**Entry:** From `apps/backend`, run `node ace masquerade:prune [--batch-size <count>]`.
**Documentation:** [Reviews and compliance](../../docs/security/reviews.md) (no separate operator guide for this command exists yet).
**Source:** [Masquerade prune command v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/commands/prune.ts), [prune transitions v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/src/prune.ts)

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
