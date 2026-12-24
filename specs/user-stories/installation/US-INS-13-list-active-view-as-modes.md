# US-INS-13 — List active View as member modes

As a hosting operator, I want to list active View as member modes so that I can see which signed-in accounts are viewing the app as another member.

**Status:** Operator
**Access:** Hosting operator or maintainer with the CapacityLens application environment and database access; command access is not checked against an in-app role.
**Entry:** From `apps/backend`, run `node ace masquerade:status [--limit <count>]`.
**Documentation:** [Roles and permissions](../../docs/getting-started/roles-and-permissions.md#view-the-company-as-a-member) describes the product context; no separate operator guide for this command exists.
**Source:** [Masquerade status command v0.13.6](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.6/commands/status.ts), [active-mode reader v0.13.6](https://github.com/Kevinjohn/oss-adonisjs-masquerade/blob/v0.13.6/src/active_modes.ts)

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
