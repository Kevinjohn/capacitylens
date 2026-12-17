# US-INS-13 — List active View as member modes

As a hosting operator, I want to list active View as member modes so that I can see which signed-in accounts are viewing the app as another member.

**Status:** Operator
**Access:** Hosting operator or maintainer with the CapacityLens application environment and database access; command access is not checked against an in-app role.
**Entry:** From `apps/backend`, run `node ace masquerade:status [--limit <count>]`.
**Documentation:** [Roles and permissions](../../docs/getting-started/roles-and-permissions.md#view-the-company-as-a-member) describes the product context; no separate operator guide for this command exists.
**Source:** [Masquerade status command v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/commands/status.ts), [active-mode reader v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/src/active_modes.ts)

## Acceptance criteria

| Input             | Control     | Required/default/conditions                                                                                                                                                            |
| ----------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--limit <count>` | Number flag | Optional; defaults to 50. Must be an integer from 1 to 1,000. A full result count prints a “first N” hint; the command does not establish whether another row exists beyond the limit. |

- The command lists active, unexpired modes across every namespace visible in the configured store. Each row gives namespace, actor ID, actor incarnation, target ID, access and expiry. It does not show names or invitation/account email addresses.
- With no active modes, it prints **No active masquerade modes in any namespace.** The command reads the store and does not change modes.
- CapacityLens uses a Lucid store and the `capacitylens` namespace. View as member is Owner/Admin initiated and read-only in the app; the operator command itself does not require the actor to hold either role.
- If the application cannot boot or the control store is unavailable, the command reports the failure and any cause it can safely expose. It may warn when malformed active rows are skipped.

## User flow

```mermaid
flowchart TD
  Start["Run masquerade:status with the service environment"] --> Read{"Can the application and control store be read?"}
  Read -->|No| Error["Read the reported setup or store failure"]
  Read -->|Yes, no active modes| Empty["See No active masquerade modes in any namespace."]
  Read -->|Yes, active modes| Report["Review actor, target, namespace, read-only access and expiry time"]
  Report -->|Result count reaches limit| More["Choose a larger --limit if more rows may need review"]
```

## Code flow

```mermaid
flowchart TD
  CLI["StatusCommand.run accepts optional --limit"] --> Limit["DEFAULT_ACTIVE_MODE_LIMIT is 50, validate integer 1..1000"]
  Limit -->|Invalid| Refuse["Ace reports invalid arguments"]
  Limit -->|Valid| Config["resolveMasqueradeConfig and runtimeStoreOpener supply the store settings"]
  Config --> List["listActiveModes opens the store and requests one activeBatch at current time"]
  List -->|No eligible active rows| Empty["Print no-active-modes result"]
  List -->|Store unavailable| Failure["completed reports store-unavailable error and safe cause"]
  List -->|Rows| Table["Print namespace, actorId, actorIncarnation, targetId, access and expiresAt"]
  Table -->|count equals limit| Hint["Print first-N hint; no look-ahead proves more rows exist"]
```

The command lists only; [masquerade:stop](US-INS-14-stop-view-as-modes.md) ends a mode, and [masquerade:prune](US-INS-15-prune-view-as-modes.md) expires stale modes and applies event retention. CapacityLens configures the shared Lucid store in [masquerade.ts](../../../apps/backend/config/masquerade.ts#L20) and the 15-minute limit in [masquerade.ts](../../../apps/backend/config/masquerade.ts#L36); its [native authority](../../../apps/backend/app/services/auth/masquerade_authority_service.ts#L14) sets namespace `capacitylens` and account-ID incarnation.

**Code references:** [Application command registration](../../../apps/backend/adonisrc.ts#L38) · [Masquerade store](../../../apps/backend/config/masquerade.ts#L20) · [Mode duration](../../../apps/backend/config/masquerade.ts#L36) · [Masquerade authority](../../../apps/backend/app/services/auth/masquerade_authority_service.ts#L14) · [Maintenance and operator commands](../../../apps/backend/providers/maintenance_provider.ts#L37) · [Masquerade status v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/commands/status.ts) · [Active mode reader v0.13.5](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.5/src/active_modes.ts)
