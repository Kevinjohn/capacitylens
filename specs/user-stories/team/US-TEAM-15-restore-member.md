# US-TEAM-15 — Restore a suspended member

As an Owner or Admin, I want to restore a suspended member so that they can use the company again with their existing role.

**Status:** Current
**Access:** Owner or Admin with current member-management authority. The target must be another manageable suspended member; the actor and Owner cannot be restored by this operation.
**Entry:** Team & access → Members → Suspended → More actions → Restore membership
**Documentation:** [Stop access](../../docs/admin/invite-teammates.md#stop-access)
**Source:** [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx); [MemberConfirmations.tsx](../../../apps/frontend/src/components/team/MemberConfirmations.tsx)

## Acceptance criteria

- **Restore membership** appears in More actions for an eligible suspended member. It opens **Restore this member?** with **Restore membership** and **Cancel**. Cancel closes without changing membership.
- Confirming restores the member to active status with the same role. Revoked sessions stay ended. If the member signed in again while suspended and still has a valid session, they can recheck company access in that session. Otherwise they sign in. Successful restoration leaves them in **Members** and shows **Member access updated.**
- A refusal shows its error. An uncertain reply warns and reconciles authoritative access before another attempt. The Owner and current actor cannot be restored by this operation.
- Restoration does not grant admission approval. If approval is not granted, the active membership remains blocked until an Owner or Admin approves it through [Waiting for approval](../settings/US-SET-19-company-admission.md). The member needs both restoration and approval when both conditions apply.

## User flow

```mermaid
flowchart TD
  row["Open a manageable member under Members → Suspended"] --> menu["More actions → Restore membership"]
  menu --> confirm{"Restore this member?"}
  confirm -->|Cancel| close["Close without changing membership"]
  confirm -->|Restore membership| request["Restore active membership"]
  request -->|Success| active["See the member in Members with the same role"]
  active -->|Current session still valid| recheck["Member rechecks company access"]
  active -->|Member is signed out| signin["Member signs in"]
  active -->|Approval still needed| blocked["See Blocked — needs approval until access is approved"]
  request -->|Refused| error["Read the refusal"]
  request -->|Outcome unclear| reconcile["Read the warning and wait for access reconciliation"]
```

## Code flow

```mermaid
flowchart TD
  row["MemberRow offers Restore membership to a manageable suspended target"] --> dialog["MemberConfirmations shows confirmation; Cancel sends nothing"]
  dialog -->|Confirm| mutation["useMembersOrchestration dispatches changeStatus to active"]
  mutation --> api["teamAccessApi.changeMemberStatus sends companyId, userId and status"]
  api --> controller["MemberStatusController validates and runs MemberMutationRequestService"]
  controller --> check["Require live members:manage; MemberMutationService checks target, self and Owner"]
  check -->|Refused| error["Show refusal"]
  check -->|Allowed| access["Access Control sets membership active in transaction"]
  access -->|Status changed| side["Clear sign-in observation, advance planning revision and write audit; sessions are not created"]
  access -->|Already in requested status| same["Return current status without effects"]
  same --> done
  side --> done["Show success notice and reload member directory"]
  api -->|Unknown outcome| recover["Warn and reconcile authoritative access before retry"]
  done -->|Approval not granted| blocked["Directory keeps Blocked — needs approval; admission decision is a separate action"]
```

**Code references:** [Password sign-in with limited access](../../../apps/backend/app/services/auth/password_sign_in_service.ts#L77) · [Session check](../../../apps/backend/app/services/auth/session_service.ts#L75) · [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx#L166) · [MemberConfirmations.tsx](../../../apps/frontend/src/components/team/MemberConfirmations.tsx#L87) · [useMembersOrchestration confirmation dispatch](../../../apps/frontend/src/components/team/useMembersOrchestration.ts#L111) · [createMemberMutations.createStatusMutation](../../../apps/frontend/src/components/team/createMemberMutations.ts#L119) · [MemberStatusController.update](../../../apps/backend/app/controllers/member_status_controller.ts#L21) · [MemberMutationRequestService.run](../../../apps/backend/app/services/membership/member_mutation_request_service.ts#L38) · [MemberMutationService.changeStatus](../../../apps/backend/app/services/membership/member_mutation_service.ts#L87) · [Member administration coverage](../../../apps/backend/tests/functional/membership/member_administration.spec.ts#L336)
