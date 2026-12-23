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

## Code flow

```mermaid
flowchart TD
  CLI["StopCommand.run parses --actor, --all and optional owner identity flags"] --> Validate{"Exactly one selector and compatible flags?"}
  Validate -->|No| Refuse["Report invalid flag combination before stopping any mode"]
  Validate -->|--all without --force| Ask["Prompt before cross-namespace stop"]
  Ask -->|Declined| Noop["Print Nothing stopped."]
  Ask -->|Confirmed| Config["Resolve configured authority and namespace"]
  Validate -->|One actor| Config
  Validate -->|--all with --force| Config
  Config -->|One actor| Namespace["StopCommand validates the namespace and requires an incarnation outside the default namespace"]
  Namespace -->|Invalid namespace or missing required incarnation| RefuseOwner["Report invalid owner input before changing a mode"]
  Namespace -->|Valid| Store["stopActiveModes opens the runtime store"]
  Config -->|All| Store
  Store -->|Unavailable| Failure["Report stop progress/error and safe cause"]
  Store -->|One actor| Identity["Validate actor ID, resolve incarnation and validate its length"]
  Identity -->|Invalid identity or unknown account without incarnation| RefuseOwner
  Identity -->|Valid| Match["Read exact namespace, actor ID and incarnation"]
  Match -->|No active row| Noop2["Report no active mode"]
  Match -->|Active row| CAS["Re-read and compare-and-set invalidated or expired transition; make up to three attempts with conflict retries"]
  Store -->|All| Batch["Scan active rows in default batches of 100, at most 100 batches"]
  Batch --> CASAll["Re-read and compare-and-set each current row; skip moved rows"]
  CAS -->|Committed| Event["Persist stopped/expired event and idle row; notify observers"]
  CASAll -->|Committed| Event
  CAS -->|Commit uncertain or exhausted conflict| Failure
  CASAll -->|Partial error, batch limit or stalled| Partial["Report completed counts and progress; operator inspects status and may rerun"]
```

The default namespace and ID incarnation come from CapacityLens’s [native authority](../../../apps/backend/app/services/auth/masquerade_authority_service.ts#L13). This operator stop is separate from the member-facing banner’s **End now** action in [US-TEAM-08](../team/US-TEAM-08-view-as-member.md).

**Code references:** [Application command registration](../../../apps/backend/adonisrc.ts#L38) · [Masquerade store](../../../apps/backend/config/masquerade.ts#L20) · [Masquerade authority](../../../apps/backend/app/services/auth/masquerade_authority_service.ts#L13) · [Masquerade stop v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/commands/stop.ts) · [Stop transitions v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/src/stop_modes.ts) · [Active mode listing](US-INS-13-list-active-view-as-modes.md) · [Member-facing View as member](../team/US-TEAM-08-view-as-member.md)
