# US-INS-24 — Replace a lost setup link or cancel its waiting approval

As a hosting operator, I want to recover an unfinished first sign-up so that I can replace a lost invitation or withdraw its automatic approval before acceptance.

**Status:** Operator
**Access:** Hosting operator with the application environment and database. Reissuing requires an address without an existing account.
**Entry:** From the backend build directory, run `node ace.js admission:bootstrap <email>` with the service environment.
**Documentation:** [Initial setup](../../docs/self-hosting/install-without-docker.md#5-open) covers issuance. There is no separate cancellation guide.
**Source:** [Command registration](../../../apps/backend/adonisrc.ts) · [Bootstrap command](https://github.com/Kevinjohn/oss-adonisjs-account-admission/blob/v0.10.5/commands/bootstrap.ts)

## Acceptance criteria

| Input           | Control             | Required/default/conditions                                                                                                                        |
| --------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `email`         | Positional argument | Required valid email address. Use the same address as the unfinished setup.                                                                        |
| `--role <role>` | String flag         | Optional for issuance, defaults to `owner`. Accepts 1–64 UTF-16 code units. Ignored for cancellation. The invitation alone grants no company role. |
| `--cancel`      | Boolean flag        | Omit to replace the unscoped invitation and its waiting approval. Supply to remove only the waiting approval.                                      |

- A replacement invalidates the previous link. Give the new printed link privately to the intended recipient. It expires after seven days. On acceptance the matching approval attaches unless the account already has an admission decision. [First-company setup](../navigation/US-NAV-14-company-picker-setup.md) grants Owner access.
- Cancellation reports `cancelled` when it removes a waiting approval or `none` when there is no matching row. The invitation can still be accepted. Cancellation leaves existing account decisions and memberships unchanged.
- If the account already exists, check its [access state](../account/US-ACCOUNT-09-limited-access.md) and use [operator approval](US-INS-09-approve-admission.md) if appropriate. Domain and confirmation requirements still apply.
- Read the command outcome before retrying. An invitation can commit before a follow-up fails or its waiting approval changes. Reissuing again replaces the previous link.

## User flow

```mermaid
flowchart TD
  start["Choose the unfinished setup address"] --> action{"What needs to change?"}
  action -->|Lost link| issue["Run bootstrap again for that address"]
  issue -->|Printed| deliver["Deliver the replacement privately and discard the old link"]
  deliver --> accept["Recipient accepts and continues setup"]
  issue -->|Account already exists| access["Check the account's access state"]
  issue -->|Failure or changed approval| check["Check the reported outcome before retrying"]
  action -->|Withdraw automatic approval| cancel["Run bootstrap with --cancel"]
  cancel -->|Cancelled| pending["Link remains usable without the waiting approval"]
  cancel -->|None| access
  cancel -->|Invalid input or failure| check
```
