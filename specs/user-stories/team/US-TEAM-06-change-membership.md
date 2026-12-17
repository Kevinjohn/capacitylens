# US-TEAM-06 — Change a member's role

As an Owner or Admin, I want to change an eligible member's role so that company access matches their responsibilities.

**Status:** Current
**Access:** Owner or Admin with current member-management authority. The target must be another active, manageable member; the current actor and Owner are ineligible.
**Entry:** Team & access → Members → Edit {member} or More actions → Edit {member}
**Documentation:** [Change a member's role](../../docs/admin/invite-teammates.md#change-a-members-role-or-schedule-row)
**Source:** [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx); [MemberConfirmations.tsx](../../../apps/frontend/src/components/team/MemberConfirmations.tsx)

## Acceptance criteria

| Field       | Control | Required/default/conditions                                                                                                                          |
| ----------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Member role | Select  | Required. Prefilled with the current role. Options are Admin, Editor and Viewer; the Owner role is not offered. Shown for manageable active members. |

- **Save role** closes the dialog and sends a request only when the selected role differs from the current role. **Cancel** closes without changing the role.
- **Change member role?** shows a summary of the selected role. A successful change shows **Role updated.** and refreshes both member lists. A refusal shows its error; an uncertain result warns and reconciles authoritative access before another attempt.
- A target that becomes ineligible is refused by the server. Ownership changes use [Transfer company ownership](../settings/US-SET-18-ownership-transfer.md). Admission approval is managed through [Waiting for approval](../settings/US-SET-19-company-admission.md).

## User flow

```mermaid
flowchart TD
  row["Open a manageable active member's row"] --> edit["Choose Edit {member}"]
  edit --> role["Review current Member role and select a new role"]
  role -->|Cancel| close["Close without changing the role"]
  role -->|Save role, unchanged| close
  role -->|Save role, changed| request["Wait for the result"]
  request -->|Success| saved["See the notice and refreshed member list"]
  request -->|Refused| refusal["Read the error"]
  request -->|Uncertain| recover["Read the warning and wait for access reconciliation"]
```

## Code flow

```mermaid
flowchart TD
  row["MemberRow exposes edit for a manageable active target"] --> dialog["MemberConfirmations preselects the current role"]
  dialog -->|Cancel| close["Close without request"]
  dialog -->|Save role| mutation["createMemberMutations.changeRole skips an unchanged role"]
  mutation -->|Changed| api["the injected members.update mutation sends companyId, userId and role"]
  api --> controller["MembersController validates and runs MemberMutationRequestService"]
  controller --> access["Require live members:manage; MemberMutationService checks target, active status, self and Owner"]
  access -->|Refused| error["Show refusal"]
  access -->|Allowed| package["Access Control applies role change in the transaction"]
  package -->|Changed| audit["Advance planning revision and write audit"]
  package -->|Unchanged direct request| same["Return current role without change effects"]
  audit --> done["Show success notice and reload member directory"]
  same --> done
  api -->|Unknown outcome| reconcile["Warn and reconcile authoritative access before retry"]
```

**Code references:** [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx#L121) · [MemberConfirmations.tsx](../../../apps/frontend/src/components/team/MemberConfirmations.tsx#L27) · [createMemberMutations.createRoleMutation](../../../apps/frontend/src/components/team/createMemberMutations.ts) · [MemberMutationRequestService.run](../../../apps/backend/app/services/membership/member_mutation_request_service.ts#L38) · [MembersController.update](../../../apps/backend/app/controllers/members_controller.ts#L40) · [MemberMutationService.changeRole](../../../apps/backend/app/services/membership/member_mutation_service.ts#L46)
