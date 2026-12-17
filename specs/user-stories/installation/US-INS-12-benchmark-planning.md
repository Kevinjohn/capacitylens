# US-INS-12 — Benchmark planning on a scratch database

As a maintainer, I want to measure planning reads and allocation writes at agency scale so that I can compare service and transaction time before changing the planning path.

**Status:** Operator

**Access:** Maintainer running a non-production backend with an empty SQLite database under the system temporary directory.

**Entry:** From `apps/backend`, run `node ace benchmark:planning` with a scratch `CAPACITYLENS_DB`.

**Documentation:** [Planning architecture and benchmark](../../docs/reference/architecture.md#one-planning-write-end-to-end)

**Source:** [BenchmarkPlanning.run](../../../apps/backend/commands/benchmark_planning.ts#L101)

## Acceptance criteria

| Input             | Control              | Required/default/conditions                                                                                                                                                |
| ----------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CAPACITYLENS_DB` | Environment variable | New, empty database file under the system temporary directory. A production run, a path outside that directory or an existing database with application tables is refused. |
| `--scale`         | Command option       | Required, `small`, `medium` or `large`. Use a fresh database for each run.                                                                                                 |
| `--iterations`    | Command option       | Measured calls per operation. Defaults to 50.                                                                                                                              |
| `--warmup`        | Command option       | Unmeasured calls per operation before sampling. Defaults to 5.                                                                                                             |

- The command creates a fictional Owner through Account Kit, seeds one company and prints the row counts. Sign-in completes before the timing samples begin. It reports service and whole-transaction p50, p95 and maximum for full planning reads, unchanged revision reads, allocation updates and allocation creates. The report also shows full-reply size and a breakdown of the time spent reading, cloning and projecting the planning dataset.
- If a check, migration or measurement fails, the command exits unsuccessfully and reports the error. A scratch database may already have been migrated or seeded. Use another unused path for a repeat measurement.

## User flow

```mermaid
flowchart TD
  START["Choose an empty scratch database and one agency size"] --> RUN["Run benchmark:planning with the desired sample and warm-up counts"]
  RUN -->|Refused setup| SETUP["Read the error and correct the scratch path, environment or scale"]
  RUN -->|Fixture prepared and measurement completes| RESULTS["Compare read and write service, transaction and component timings"]
  RUN -->|Migration, seed or measurement fails| RETRY["Read the error and use an unused scratch database for another run"]
```

## Code flow

```mermaid
flowchart TD
  CLI["BenchmarkPlanning.run checks scale and assertScratchDatabase checks environment and path"] --> CHECK["Query sqlite_master for existing application tables"]
  CHECK -->|Empty| MIGRATE["Run migration:run and verify no company or identity exists"]
  MIGRATE --> SEED["Seed the company and sign in the fictional Owner through Account Kit"]
  SEED --> MAIN["measureAll invokes PlanningService through CurrentActorService.withActor"]
  MAIN --> PARTS["measureComponents times repository, SQL, model and projection work"]
  PARTS --> REPORT["Print timing tables, restore instrumentation and end the benchmark sign-in"]
  CLI -->|Invalid scale, environment or path| ERROR["OperatorCommand.completed reports failure"]
  CHECK -->|Tables found| ERROR
  MIGRATE -->|Migration or emptiness check fails| ERROR
  SEED -->|Seed fails| ERROR
  MAIN -->|Measurement fails| CLEAN["Restore instrumentation and end the benchmark sign-in"]
  PARTS -->|Measurement fails| CLEAN
  CLEAN --> ERROR
```

**Code references:** [BenchmarkPlanning options and setup](../../../apps/backend/commands/benchmark_planning.ts#L86) · [Scratch database check](../../../apps/backend/commands/benchmark_planning.ts#L161) · [Fictional scale fixtures](../../../apps/backend/commands/_planning_benchmark_rows.ts#L29) · [Service timings](../../../apps/backend/commands/benchmark_planning.ts#L240) · [Component timings](../../../apps/backend/commands/benchmark_planning.ts#L398) · [Operator command failure](../../../apps/backend/commands/_operator_command.ts#L9)
