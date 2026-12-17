# US-TEAM-14 — Suspend a member

As an Owner or Admin, I want to suspend a manageable member so that they immediately lose company access while their role and history remain intact.

**Status:** Current
**Access:** Owner or Admin with current member-management authority. Another manageable active member is required; the actor and Owner cannot be suspended.
**Entry:** Team & access → Members → More actions → Suspend
**Documentation:** [Stop access](../../docs/admin/invite-teammates.md#stop-access)
**Source:** [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx); [MemberConfirmations.tsx](../../../apps/frontend/src/components/team/MemberConfirmations.tsx)

## Acceptance criteria

- **Suspend** appears in More actions for an eligible active member. It asks **Suspend this member?** with **Suspend** and **Cancel**. Cancel closes without changing membership.
- Confirming signs the member out of all sessions in the same transaction, changes their status to suspended, keeps their role and history, and moves them to **Suspended**. They cannot restore access themselves.
- A successful change shows **Member access updated.** and refreshes the member lists. A refusal shows its error. An uncertain reply warns and reconciles authoritative access before another attempt. The Owner and current actor cannot be suspended.
- Suspending does not grant or remove admission approval. If approval is also needed, use [Approve or decline company admission](../settings/US-SET-19-company-admission.md).

## User flow

```mermaid
flowchart TD
  row["Open a manageable active member's row"] --> menu["More actions → Suspend"]
  menu --> confirm{"Suspend this member?"}
  confirm -->|Cancel| close["Close without changing membership"]
  confirm -->|Suspend| request["End access and all sign-ins"]
  request -->|Success| inactive["Select Suspended and see the member with the same role"]
  request -->|Refused| error["Read the refusal"]
  request -->|Outcome unclear| reconcile["Read the warning and wait for access reconciliation"]
```

## Code flow

```mermaid
flowchart TD
  row["MemberRow offers Suspend to a manageable active target"] --> dialog["MemberConfirmations shows confirmation; Cancel sends nothing"]
  dialog -->|Confirm| mutation["useMembersOrchestration dispatches changeStatus to suspended"]
  mutation --> api["the injected memberStatus.update mutation sends companyId, userId and status"]
  api --> controller["MemberStatusController validates and runs MemberMutationRequestService"]
  controller --> check["Require live members:manage; MemberMutationService checks target, self and Owner"]
  check -->|Refused| error["Show refusal"]
  check -->|Allowed| access["Access Control sets membership suspended in transaction"]
  access -->|Status changed| revoke["Account Kit revokes all target sessions"]
  access -->|Already in requested status| same["Return current status without effects"]
  same --> closeStreams
  revoke --> side["Advance planning revision and write audit"]
  side --> closeStreams["After the transaction, MemberStatusController closes the member’s company planning event streams"]
  closeStreams --> done["Show success notice and reload member directory"]
  api -->|Unknown outcome| recover["Warn and reconcile authoritative access before retry"]
```

**Code references:** [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx#L166) · [MemberConfirmations.tsx](../../../apps/frontend/src/components/team/MemberConfirmations.tsx#L87) · [useMembersOrchestration confirmation dispatch](../../../apps/frontend/src/components/team/useMembersOrchestration.ts) · [createMemberMutations.createStatusMutation](../../../apps/frontend/src/components/team/createMemberMutations.ts) · [MemberStatusController.update](../../../apps/backend/app/controllers/member_status_controller.ts#L25) · [MemberMutationRequestService.run](../../../apps/backend/app/services/membership/member_mutation_request_service.ts#L38) · [MemberMutationService.changeStatus](../../../apps/backend/app/services/membership/member_mutation_service.ts#L83) · [Member administration coverage](../../../apps/backend/tests/functional/membership/member_administration.spec.ts#L312)
