# US-SET-18 — Transfer company ownership

As an Owner, I want to transfer company ownership so that another active Admin can take responsibility.

**Status:** Current
**Access:** Current Owner for a new transfer, outside View as member.
**Entry:** Team & access → Transfer ownership tab → Manage ownership
**Documentation:** [Transfer ownership](../../docs/owner/responsibilities.md#transfer-ownership)
**Source:** [OwnershipTransferCard.tsx](../../../apps/frontend/src/components/team/OwnershipTransferCard.tsx); [useOwnershipTransfer.ts](../../../apps/frontend/src/components/team/useOwnershipTransfer.ts)
**Coverage:** [Transfer and interrupted transfer](../../../e2e/ownership-transfer.auth.spec.ts)

## Acceptance criteria

| Field      | Control        | Required/default/conditions                                                                                                                                                                       |
| ---------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next Owner | Member picker  | Initially blank each time Manage ownership opens, with **Choose an active Admin**. Requires another active Admin from the current company member directory who meets the current admission rules. |
| Password   | Password input | Initially blank. Current Owner's password, required in the confirmation dialog.                                                                                                                   |

- **Manage ownership** refreshes the shared member directory. Cancel the password dialog to keep the selection in the chooser. The chooser shows **Try again** if it has no accepted member list and the read fails and explains when there is no eligible Admin: make someone an Admin, or approve an Admin whose access was revoked. **Transfer ownership** becomes available with an eligible selection. **Cancel** in the password dialog returns to the chooser. **Close** in the chooser dismisses it.
- **Continue** submits the transfer. The new Owner and former Owner's Admin role take effect together.
- When mail is configured, a completed transfer emails the former Owner (**Ownership of {company} was transferred**: their role is now Admin, and to contact their administrator and change their password if they did not authorise it) and the new Owner (**You are now the Owner of {company}**), after the transaction commits. Each email is sent independently; a failure is logged without addresses and the transfer still succeeds. A replayed command sends no email. Without mail configured, nothing is sent. A stale or ineligible nominee shows a refusal. When the outcome is unknown, the app rechecks access and directs the caller to check roles in **Members**. The warning remains visible even if the transfer completed and the former Owner lost the transfer tab. If refreshing access fails, it closes the company and asks the person to reopen it. An exact API replay with the same operation identity returns the original receipt without a new password confirmation, as long as the caller still has company access. This includes the former Owner, who is now an Admin.

## User flow

```mermaid
flowchart TD
  open["Open Manage ownership"] -->|Candidates available| nominee["Choose an active Admin as Next Owner"]
  open -->|Cannot read| retry["Try again"]
  retry --> open
  open -->|No eligible Admin| empty["Read the explanation"]
  nominee -->|Close| close["Dismiss chooser"]
  nominee -->|Transfer ownership| proof["Enter current Password → Continue"]
  proof -->|Cancel| nominee
  proof -->|Password refused| passwordError["Read the error in the password dialog"]
  proof -->|Proof accepted| chooser["Return to the chooser with the nominee selected while transfer runs"]
  chooser -->|Transfer refused| error["Read the transfer error in the chooser"]
  chooser -->|Transfer confirmed| ready["Recheck access and show success"]
  chooser -->|Outcome unclear| uncertain["Recheck access and read the warning"]
  ready -->|Access recheck fails| reopen["Reopen company"]
  uncertain -->|Access recheck fails| reopen
```
