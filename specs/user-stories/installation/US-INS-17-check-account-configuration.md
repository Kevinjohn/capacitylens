# US-INS-17 — Diagnose account and membership configuration

As a hosting operator, I want to inspect account and membership checks so that I can find configuration or data problems before relying on sign-in and invitations.

**Status:** Operator

**Access:** Hosting operator with the application environment and its migrated database.

**Entry:** `node ace account-kit:doctor` and `node ace access-control:doctor`

**Documentation:** [Reviews and compliance](../../docs/security/reviews.md) (no separate operator guide for these commands exists yet).

**Source:** [Account Kit doctor v0.17.5](https://github.com/Kevinjohn/oss-adonisjs-account-kit/blob/v0.17.5/commands/doctor.ts) · [Access Control doctor v0.10.5](https://github.com/Kevinjohn/oss-adonisjs-access-control/blob/v0.10.5/commands/doctor.ts)

## Acceptance criteria

| Input                | Control                     | Required/default/conditions                                                              |
| -------------------- | --------------------------- | ---------------------------------------------------------------------------------------- |
| `--app-url <origin>` | Account Kit string flag     | Optional fallback when the Account Kit config omits the backend origin.                  |
| `--scope <id>`       | Access Control string flag  | Optional. Narrows membership row checks to the named scope ID. Omit to check all scopes. |
| `--json`             | Access Control boolean flag | Optional. Emits the report as JSON. Omit for one result line per check.                  |

- `account-kit:doctor` reports config, limiter, origin and database checks. A failed check exits 1. A successful report leaves mail delivery, callback behavior and application access policy to their own journey tests.
- `access-control:doctor` checks schema constraints, membership roles and statuses, ownership, account and scope references, invitation records and Account Kit compatibility. It reports counts and can include sample identifiers. Exit status 0 means the reported checks passed, 1 means findings and 2 means the check could not run.
- The commands report results without repairing configuration or data.

## User flow

```mermaid
flowchart TD
  START["Run the doctor for the boundary you want to check"] --> PATH{"Which diagnosis?"}
  PATH -->|Account Kit| ACCOUNT["Read configuration, limiter, origin and persistence checks"]
  PATH -->|Access Control| ACCESS["Read membership and invitation checks, optionally for one scope"]
  ACCOUNT -->|Finding| FIX["Read the failed check and correct the installation before running again"]
  ACCESS -->|Finding or command could not run| FIX
  ACCOUNT -->|Checks pass| DONE["Use the report as configuration evidence"]
  ACCESS -->|Checks pass| DONE
```

## Code flow

```mermaid
flowchart TD
  CLI["Package commands are registered at app boot"] --> KIT["AccountKitDoctor.run reads installed config and calls runDoctor"]
  CLI --> ACL["AccessControlDoctor.run resolves Access Control, Lucid and package versions"]
  KIT -->|Findings| KITFAIL["Print failed checks and exit 1"]
  KIT -->|Clean| KITPASS["Print the results and limits of the checks"]
  ACL --> SCAN["runDoctor checks one database snapshot with the optional scope filter"]
  SCAN -->|Clean or findings| REPORT["Print rows or JSON; exit 0 or 1 respectively"]
  ACL -->|Cannot run| ERROR["Print error and exit 2"]
  SCAN -->|Cannot run| ERROR
```

**Code references:** [Account Kit doctor v0.17.5](https://github.com/Kevinjohn/oss-adonisjs-account-kit/blob/v0.17.5/commands/doctor.ts) · [Access Control doctor command v0.10.5](https://github.com/Kevinjohn/oss-adonisjs-access-control/blob/v0.10.5/commands/doctor.ts) · [Access Control checks v0.10.5](https://github.com/Kevinjohn/oss-adonisjs-access-control/blob/v0.10.5/src/doctor.ts) · [Application command registration](../../../apps/backend/adonisrc.ts#L34-L37)
