# US-INS-19 — Issue an operator invitation

As a hosting operator, I want to issue an invitation from the backend so that an unregistered person can create an account when I manage delivery or the installation directly.

**Status:** Operator

**Access:** Hosting operator with the application environment and database access. The recipient address must be unregistered.

**Entry:** `node ace account-kit:invite <email> --role <role> [--scope <company-id>] [--print]`

**Documentation:** [Operator actions](../REFERENCE.md#operator-actions) · [Request company admission](../team/US-TEAM-05-request-admission.md)

**Source:** [Account Kit command v0.17.5](https://github.com/Kevinjohn/oss-adonisjs-account-kit/blob/v0.17.5/commands/invite.ts) · [Application command registration](../../../apps/backend/adonisrc.ts#L34) · [Invitation acceptance callback](../../../apps/backend/providers/package_callbacks_provider.ts#L89)

## Acceptance criteria

| Input                  | Control          | Required/default/conditions                                                                                                                                                 |
| ---------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `email`                | Positional email | Required. Valid email address with no existing account.                                                                                                                     |
| `--role <role>`        | String flag      | Required, 1–64 UTF-16 code units. For company membership, acceptance requires the exact role key `viewer`, `editor` or `admin`.                                             |
| `--scope <company-id>` | String flag      | Optional, 1–255 UTF-16 code units when present. Company membership requires a canonical stored company ID and a company ready for members. Omit for an unscoped invitation. |
| `--print`              | Boolean flag     | Optional. Print the private acceptance link instead of invoking email delivery. Use this flag when mail is unavailable.                                                     |

- Without `--print`, the command requests email delivery. Without a configured mail host the product callback has no Team request in which to return a link. The invitation can be saved without reaching the recipient. Reissue with `--print` and deliver the replacement privately.
- Issuing the invitation creates no account or membership. It replaces a pending invitation for the same address and scope, and the newly issued link expires in seven days.
- A recipient follows [the browser acceptance flow](../team/US-TEAM-04-accept-invitation.md). An unscoped invitation adds no company membership. A valid scoped invitation can add its specified role when accepted; invalid, missing or unready company scope, an invalid membership role or an existing membership refuses that grant. A refused grant undoes the whole acceptance, so no account is created and the link stays unused.
- The operator is recorded without an inviter identity, so acceptance supplies no inviter approval. The person still needs to satisfy the installation's admission checks, including approval. Use [the bootstrap command](US-INS-01-install-one-agency.md) for the first Owner or [operator approval](US-INS-09-approve-admission.md) for an eligible existing account.
- If the invitation commits and follow-up delivery or notification fails, read the reported result and treat any retry as a replacement. Printing a link makes the operator responsible for giving it to the intended recipient.

## User flow

```mermaid
flowchart TD
  START["Enter unregistered email and role; choose optional company and delivery mode"] --> ISSUE{"Does issuance succeed?"}
  ISSUE -->|Refused| FIX["Correct the input or use the existing-account approval path"]
  ISSUE -->|Issued; follow-up failed| REVIEW["Check the reported invitation; a retry replaces it"]
  ISSUE -->|Printed or emailed| LINK["Deliver the printed link or have the recipient open their email"]
  ISSUE -->|No mail and no printed link| retry["Reissue with the print flag"]
  LINK -->|Expired or invalid| REVIEW
  LINK -->|Valid proof| ACCEPT{"Can acceptance grant the requested membership?"}
  ACCEPT -->|No company requested| ACCOUNT["Create account with no company membership"]
  ACCEPT -->|Valid company and role| SCOPED["Create account and membership"]
  ACCEPT -->|Company grant refused| FIX
  ACCOUNT --> CHECK["Complete verification or approval as required"]
  SCOPED --> CHECK
```
