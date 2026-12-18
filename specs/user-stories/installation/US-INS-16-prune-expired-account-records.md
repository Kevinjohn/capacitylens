# US-INS-16 — Prune expired account records

As a hosting operator, I want to count or clear expired account records so that I can inspect storage upkeep and run a bounded cleanup when needed.

**Status:** Operator

**Access:** Hosting operator with the application environment and database access.

**Entry:** `node ace account-kit:prune`

**Documentation:** [Reviews and compliance](../../docs/security/reviews.md) (no separate operator guide for this command exists yet).

**Source:** [Account Kit prune command v0.17.5](https://github.com/Kevinjohn/oss-adonisjs-account-kit/blob/v0.17.5/commands/prune.ts)

## Acceptance criteria

| Input           | Control      | Required/default/conditions                                                               |
| --------------- | ------------ | ----------------------------------------------------------------------------------------- |
| `--dry-run`     | Boolean flag | Optional. Counts without deleting. Omit to delete eligible expired rows.                  |
| `--batch-size`  | Integer flag | Optional. Defaults to 100. Accepts 1–1,000 candidate rows per batch.                      |
| `--max-batches` | Integer flag | Optional. Defaults to 100. Accepts 1–1,000 batches shared across the tables for this run. |

- The command checks tables for expired Account Kit records. Session eligibility includes the stored expiry and the configured 14-day idle and 90-day absolute limits. Expiry is enforced even before the records are removed.
- The report lists each table’s count, marks a bounded partial count, and identifies missing or unscanned tables. A dry run uses the same shared limit. Percentages or totals for the whole database cannot be inferred from a partial report.
- Invalid batch limits fail before scanning. A failed cleanup can follow completed batches. Run another pass after addressing the error. The application also runs Account Kit pruning at startup and hourly.

## User flow

```mermaid
flowchart TD
  START["Run account-kit:prune with the desired batch limits"] --> CHOOSE{"Dry run requested?"}
  CHOOSE -->|Yes| COUNT["Report expired rows without deleting them"]
  CHOOSE -->|No| DELETE["Delete expired records in bounded batches and print counts"]
  COUNT --> REPORT["Read which tables were complete, partial, missing or unscanned"]
  DELETE --> REPORT
  START -->|Invalid limit or execution failure| ERR["Read the error and correct the input or database before another pass"]
```

## Code flow

```mermaid
flowchart TD
  CLI["PruneAccountKit.run resolves the installed Account Kit config"] --> SCAN["pruneExpiredWithScanStatus validates limits and probes tables"]
  SCAN -->|Invalid limit or database error| ERR["Return command failure"]
  SCAN --> FILTER["Read a bounded batch of eligible expired rows per table"]
  FILTER -->|Dry run| COUNT["Count rows that still meet the expiry predicate"]
  FILTER -->|Cleanup| DELETE["Delete rows that still meet the expiry predicate"]
  COUNT --> BUDGET{"More eligible rows within the shared budget?"}
  DELETE --> BUDGET
  BUDGET -->|Yes| FILTER
  BUDGET -->|No| REPORT["Report complete, partial, missing or unscanned tables"]
```

**Code references:** [PruneAccountKit.run v0.17.5](https://github.com/Kevinjohn/oss-adonisjs-account-kit/blob/v0.17.5/commands/prune.ts) · [pruneExpiredWithScanStatus v0.17.5](https://github.com/Kevinjohn/oss-adonisjs-account-kit/blob/v0.17.5/src/maintenance.ts) · [Package registration](../../../apps/backend/adonisrc.ts#L34) · [Scheduled pruning](../../../apps/backend/providers/maintenance_provider.ts#L33)
