# US-TEAM-06 — Change a member's role or access

As an Owner or Admin, I want to change an eligible member's role or active status so that company access matches their responsibilities.

**Status:** Current
**Access:** Owner or Admin with member-management authority. The current actor and Owner are ineligible targets.
**Entry:** Team & access → Members → member actions
**Documentation:** [Change a member's role or schedule row](../../docs-src/admin/invite-teammates.md#change-a-members-role-or-schedule-row); [Stop access](../../docs-src/admin/invite-teammates.md#stop-access)
**Source:** [MemberConfirmations.tsx](../../apps/frontend/src/components/team/MemberConfirmations.tsx); [MemberRow.tsx](../../apps/frontend/src/components/team/MemberRow.tsx)

## Acceptance criteria

| Field       | Control | Required/default/conditions                                                                                                      |
| ----------- | ------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Member role | Select  | Required. Starts at the member's current role with Admin, Editor and Viewer available. Only shown for manageable active members. |

- The **Edit {member}** pencil or **More actions** opens **Change member role?**, with a summary for the selected role. **Save role** closes the dialog and dispatches only a changed role. **Cancel** leaves the current role.
- **Suspend** and **Restore membership** appear in **More actions** for the applicable active or suspended member. Each asks for explicit confirmation. Suspending signs the member out of every session in the same change, stops access and keeps the role. Restoring uses that role and leaves sessions alone.
- A member whose admission approval is not granted (waiting, declined or withdrawn) shows **Blocked — needs approval** and is never presented as a plain active member. A manageable one also offers **Approve access** (**Approve access for {member}**), which approves through the [admission decision](../settings/US-SET-19-company-admission.md) without a confirmation and shows **Access approved.** The shared team cache updates in place for non-admin members when settled and healthy; otherwise it reloads, and active-Admin approval always reloads the full projection. A refusal or failure shows the error and reloads the shared team query.
- Suspension and approval are independent. A suspended member whose approval is not granted shows **Suspended** and **Blocked — needs approval** with both **Restore membership** and **Approve access**. Restoring leaves **Blocked — needs approval** until they are approved, and approving never lifts a suspension.
- Successful changes show a notice and refresh **Members** and **Suspended members**. A confirmed refusal shows its error. An uncertain reply shows an uncertainty notice and reconciles authoritative access before another action.

For session revocation without a role or status change, see
[Sign out a member everywhere](US-TEAM-12-sign-out-member-sessions.md).

## User flow

```mermaid
flowchart TD
  open["Open a manageable member's row"] --> action{"Role or access?"}
  action -->|Edit active member| edit["Choose Member role and select Save role"]
  action -->|More actions| status["Confirm Suspend or Restore membership"]
  action -->|Blocked — needs approval| approve["Select Approve access"]
  approve --> request
  edit -->|Unchanged| close["Close without saving"]
  edit -->|Cancel| close
  status -->|Cancel| close
  edit -->|Changed| request["Wait for result"]
  status -->|Confirmed| request
  request -->|Success| saved["See the notice and refreshed member list"]
  request -->|Refused| refusal["Read the error"]
  request -->|Uncertain| reread["Read the warning and wait for access reconciliation"]
```

## Code flow

```mermaid
flowchart TD
  row["MemberRow uses manage flag and active status to offer actions"] --> role["MemberConfirmations preselects current role"]
  row --> status["MemberConfirmations shows status confirmation"]
  row -->|needsApproval and manage| approve["createAccessApproval sends teamAccessApi.decideAdmission approve"]
  approve --> admission["AdmissionDecisionService checks live approval authority; a suspended membership stays suspended"]
  admission -->|Confirmed| approved["Show Access approved"]
  approved --> patch["Patch non-admin member in a settled healthy cache; otherwise reload. Always reload active-Admin approval for ownership-candidate projection"]
  patch -->|Cache patched| done["Use the patched member directory"]
  patch -->|Fallback or active Admin| refreshAll["Reload shared Members and Waiting for approval query"]
  admission -->|Refused or failed| approvalError["Show the approval action error and reload the shared team query"]
  approvalError --> refreshAll
  role -->|Save role| check["createRoleMutation skips unchanged roles"]
  status -->|Confirm status| checkStatus["createStatusMutation skips unchanged status"]
  check -->|Changed| roleApi["teamAccessApi.changeMemberRole sends role request"]
  checkStatus -->|Changed| statusApi["teamAccessApi.changeMemberStatus sends status request"]
  roleApi --> trx["MembersController or MemberStatusController runs the scoped MemberMutationService transaction"]
  statusApi --> trx
  trx --> access["Validate target and run authorised Access Control change"]
  access -->|Unchanged direct request| same["Return current role or status"]
  access -->|Role changed| persist["Advance planning revision and write audit"]
  access -->|Suspended| revoke["Account Kit revokes all target sessions in this transaction"]
  access -->|Restored| reset["Clear member sign-in observation"]
  revoke --> reset
  reset --> persist
  access -->|Refused| denied["Show refusal"]
  persist --> complete["Show success and refresh member directory"]
  roleApi -->|Unknown| recover["Show uncertainty and reconcile authoritative access"]
  statusApi -->|Unknown| recover
```

**Code references:** [MemberRow.tsx](../../apps/frontend/src/components/team/MemberRow.tsx#L119) · [More actions](../../apps/frontend/src/components/team/MemberRow.tsx#L257) · [MemberConfirmations.tsx](../../apps/frontend/src/components/team/MemberConfirmations.tsx#L40) · [createMemberMutations.createAccessApproval](../../apps/frontend/src/components/team/createMemberMutations.ts#L193) · [useMembersOrchestration.ts](../../apps/frontend/src/components/team/useMembersOrchestration.ts#L347) · [useTeamDirectory.applyTeamSnapshotPatch](../../apps/frontend/src/components/team/useTeamDirectory.ts#L172) · [membership.ts](../../apps/backend/start/routes/membership.ts#L14) · [member_mutation_service.ts](../../apps/backend/app/services/membership/member_mutation_service.ts#L39) · [member_administration.spec.ts](../../apps/backend/tests/functional/membership/member_administration.spec.ts#L336)
