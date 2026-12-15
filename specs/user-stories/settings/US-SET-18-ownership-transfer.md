# US-SET-18 — Transfer company ownership

As an Owner, I want to transfer company ownership so that another active Admin can take responsibility.

**Status:** Current
**Access:** Current Owner for a new transfer, outside View as member.
**Entry:** Team & access → Transfer ownership tab → Manage ownership
**Documentation:** [Transfer ownership](../../docs/owner/responsibilities.md#transfer-ownership)
**Source:** [OwnershipTransferCard.tsx](../../../apps/frontend/src/components/team/OwnershipTransferCard.tsx); [useOwnershipTransfer.ts](../../../apps/frontend/src/components/team/useOwnershipTransfer.ts)

## Acceptance criteria

| Field      | Control        | Required/default/conditions                                                                                                                                                                       |
| ---------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Next Owner | Member picker  | Initially blank each time Manage ownership opens, with **Choose an active Admin**. Requires another active Admin from the current company member directory who meets the current admission rules. |
| Password   | Password input | Initially blank. Current Owner's password, required in the confirmation dialog.                                                                                                                   |

- **Manage ownership** refreshes the shared member directory. Cancel the password dialog to keep the selection in the chooser. The chooser shows **Try again** if it has no accepted member list and the read fails and explains when there is no eligible Admin: make someone an Admin, or approve an Admin whose access was revoked. **Transfer ownership** becomes available with an eligible selection. **Cancel** in the password dialog returns to the chooser. **Close** in the chooser dismisses it.
- **Continue** submits the transfer. The new Owner and former Owner's Admin role take effect together.
- When mail is configured, a completed transfer emails the former Owner (**Ownership of {company} was transferred**: their role is now Admin, and to contact their administrator and change their password if they did not authorise it) and the new Owner (**You are now the Owner of {company}**), after the transaction commits. Each email is sent independently; a failure is logged without addresses and the transfer still succeeds. A replayed command sends no email. Without mail configured, nothing is sent. A stale or ineligible nominee shows a refusal. When the outcome is unknown, the app shows an error and reconciles access. If refreshing access fails, it closes the company and asks the person to reopen it.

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
  chooser -->|Outcome unclear| uncertain["Read the error and recheck access"]
  ready -->|Access recheck fails| reopen["Reopen company"]
  uncertain -->|Access recheck fails| reopen
```

## Code flow

```mermaid
flowchart TD
  card["OwnershipTransferCard reads active Admin candidates from the shared scoped member query"] -->|Read failure| retry["Show Try again"]
  retry --> card
  card -->|Chooses another active Admin| dialog["PasswordConfirmationDialog requests transfer-ownership proof for toUserId"]
  dialog -->|Cancel| card
  dialog -->|Refused| inline["Show password confirmation error"]
  dialog -->|Confirmed| chosen["OwnershipTransferCard returns to the nominee chooser"]
  chosen --> request["teamAccessApi.transferOwnership sends target and proof without operation headers; the server mints both"]
  request --> guard["OwnershipTransfersController validates and uses withActor; OwnershipTransferService.transfer requires current active company access"]
  api["Direct API request may carry X-Account-Operation-Id and Idempotency-Key together"] --> guard
  guard -->|Exact match for the paired operation identity| replay["Return stored receipt when actor, target and operation match"]
  guard -->|New operation| checks["Check live Owner, eligible active admitted Admin and one-Owner rule before consuming proof"]
  guard -->|Access or operation refused| refusal["Show transfer refusal in the chooser"]
  checks -->|Refused| refusal
  checks -->|Proof checked and spent| swap["Commit role swap, revision, audit and operation receipt"]
  swap --> notify["OwnershipTransfersController attempts independent notices after commit when mail is configured"]
  notify --> reconcile["settleTransfer clears scoped queries, refreshes auth and reprojects access"]
  replay --> direct["Return receipt to direct API caller without notices"]
  checks -->|Proof rejected| refusal
  request -->|Reply unknown| uncertain["Show uncertainty and reconcile access"]
  uncertain --> reconcile
  reconcile -->|Confirmed transfer and reconciliation succeeds| done["Show success notice"]
  reconcile -->|Access refresh fails| closed["Close company and show reopen notice"]
```

An exact direct API replay uses the same operation identity and requires current company access, so a former Owner now serving as Admin can receive the matching receipt without spending fresh proof. See [password proof issuance](../data/US-DAT-08-preview-exact-import.md#code-flow) for the shared confirmation boundary.

**Code references:** [OwnershipTransferCard.tsx](../../../apps/frontend/src/components/team/OwnershipTransferCard.tsx#L25) · [useOwnershipTransfer.ts](../../../apps/frontend/src/components/team/useOwnershipTransfer.ts#L36) · [Transfer reconciliation](../../../apps/frontend/src/components/team/useOwnershipTransfer.ts#L86) · [teamAccessApi.ts](../../../apps/frontend/src/account/teamAccessApi.ts#L286) · [ownership_transfers_controller.ts](../../../apps/backend/app/controllers/ownership_transfers_controller.ts#L25) · [ownership_transfer_service.ts](../../../apps/backend/app/services/membership/ownership_transfer_service.ts#L61) · [account_operation_service.ts](../../../apps/backend/app/services/account_operation_service.ts#L33) · [account_operation_retries.spec.ts](../../../apps/backend/tests/functional/membership/account_operation_retries.spec.ts)
