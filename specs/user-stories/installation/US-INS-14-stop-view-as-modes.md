# US-INS-14 — End active View as member modes

As a hosting operator, I want to end an active View as member mode so that the affected account returns to its own app view.

**Status:** Operator
**Access:** Hosting operator or maintainer with the CapacityLens application environment and database access; command access is not checked against an in-app role.
**Entry:** From `apps/backend`, run `node ace masquerade:stop --actor <id>` or `node ace masquerade:stop --all`.
**Documentation:** [Roles and permissions](../../docs/getting-started/roles-and-permissions.md#view-the-company-as-a-member) describes the product context; no separate operator guide for this command exists.
**Source:** [Masquerade stop command v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/commands/stop.ts), [stop transitions v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/src/stop_modes.ts)

## Acceptance criteria

| Input                   | Control      | Required/default/conditions                                                                                                                                                                                                                                    |
| ----------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--actor <id>`          | String flag  | Selects the acting account whose mode is ended. It is mutually exclusive with `--all`; copy the exact ID from `masquerade:status`. Required when `--all` is absent, 1–255 UTF-8 bytes.                                                                         |
| `--all`                 | Boolean flag | Mutually exclusive with `--actor`; ends every active mode in every namespace. Prompts for confirmation unless `--force` is also supplied.                                                                                                                      |
| `--force`               | Boolean flag | Optional; skips only the confirmation for `--all`.                                                                                                                                                                                                             |
| `--namespace <name>`    | String flag  | Optional with `--actor`; defaults to the configured namespace (`capacitylens`). A different namespace requires `--incarnation`. Accepts 1–128 UTF-8 bytes, starting with an ASCII letter or digit and followed by ASCII letters, digits, `.`, `_`, `:` or `-`. |
| `--incarnation <value>` | String flag  | Optional with `--actor`; identifies an account incarnation. It is refused with `--all`. CapacityLens uses account ID as the incarnation. Accepts 1–128 UTF-8 bytes.                                                                                            |

- Supply exactly one of `--actor` or `--all`. Other combinations (including `--namespace` or `--incarnation` with `--all`) fail without changing a mode.
- Ending one actor’s mode does not prompt. If no active mode matches the exact owner identity, the command reports that no mode was active. An already expired mode is recorded as expired rather than operator-stopped.
- Confirming `--all` stops all modes visible in the store across namespaces. Declining prints **Nothing stopped.** The scan uses batches of 100, up to 100 batches per invocation; the CLI has no batch-size flag. If the run reports a batch limit or no progress, review `masquerade:status` and rerun for remaining modes.
- Stop uses revision-checked transitions and makes up to three attempts for one actor, including up to two retries on conflict. On a reported failure or uncertain commit, inspect current status before retrying. The next requests observe the ended mode and restore the actor’s own projection.

## User flow

```mermaid
flowchart TD
  Start["Review active IDs with masquerade:status"] --> Choice{"End one actor or every active mode?"}
  Choice -->|One actor| One["Run masquerade:stop --actor with the exact actor ID"]
  Choice -->|All namespaces| All["Run masquerade:stop --all"]
  All --> Confirm{"Confirm ending every active mode?"}
  Confirm -->|No| None["See Nothing stopped."]
  Confirm -->|Yes, or --force| Execute["End active modes in bounded batches"]
  One --> Execute
  Execute -->|Ended| Restored["Affected accounts return to their own app projection on the next request"]
  Execute -->|No matching mode| Noop["See that no active mode matched"]
  Execute -->|Partial progress or uncertain failure| Check["Check masquerade:status before retrying"]
```
