# US-TEAM-06 — Change a member's role or access

As an Owner or Admin, I want to change an eligible member's role or active status, or sign them out everywhere, so that company access matches their responsibilities.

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
- **Suspend** and **Restore membership** appear in **More actions** for the applicable active or suspended member. Each asks for explicit confirmation. Suspending stops access and keeps the role. Restoring uses that role.
- **Sign out everywhere** appears in **More actions** for every manageable member and asks for explicit confirmation. It ends every session the member has; their next request asks them to sign in again, and their membership and role are unchanged. View as member refuses it.
- Successful changes show a notice and refresh **Members** and **No longer active**. A confirmed refusal shows its error. An uncertain reply shows an uncertainty notice and reconciles authoritative access before another action.

## User flow

```mermaid
flowchart TD
  open["Open a manageable member's row"] --> action{"Role or access?"}
  action -->|Edit active member| edit["Choose Member role and select Save role"]
  action -->|More actions| status["Confirm Suspend, Restore membership or Sign out everywhere"]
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
  row --> status["MemberConfirmations shows status or sign-out confirmation"]
  role -->|Save role| check["createRoleMutation skips unchanged roles"]
  status -->|Confirm status| checkStatus["createStatusMutation skips unchanged status"]
  check -->|Changed| roleApi["teamAccessApi.changeMemberRole sends role request"]
  checkStatus -->|Changed| statusApi["teamAccessApi.changeMemberStatus sends status request"]
  status -->|Confirm sign-out| sessionsApi["teamAccessApi.revokeMemberSessions sends sessions request"]
  sessionsApi --> revoke["MemberSessionsController runs MemberMutationService.revokeSessions: Account Kit revokeAllForUser and audit in one transaction"]
  revoke -->|Revoked| complete
  revoke -->|Refused| denied
  sessionsApi -->|Unknown| recover
  roleApi --> trx["MembersController or MemberStatusController runs the scoped MemberMutationService transaction"]
  statusApi --> trx
  trx --> access["Validate target and run authorised Access Control change"]
  access -->|Unchanged direct request| same["Return current role or status"]
  access -->|Role changed| persist["Advance planning revision and write audit"]
  access -->|Status changed| reset["Clear member sign-in observation"]
  reset --> persist
  access -->|Refused| denied["Show refusal"]
  persist --> complete["Show success and refresh member directory"]
  roleApi -->|Unknown| recover["Show uncertainty and reconcile authoritative access"]
  statusApi -->|Unknown| recover
```

**Code references:** [MemberRow.tsx](../../apps/frontend/src/components/team/MemberRow.tsx#L119) · [More actions](../../apps/frontend/src/components/team/MemberRow.tsx#L257) · [MemberConfirmations.tsx](../../apps/frontend/src/components/team/MemberConfirmations.tsx#L40) · [createMemberMutations.ts](../../apps/frontend/src/components/team/createMemberMutations.ts#L55) · [membership.ts](../../apps/backend/start/routes/membership.ts#L14) · [member_mutation_service.ts](../../apps/backend/app/services/membership/member_mutation_service.ts#L39) · [member_administration.spec.ts](../../apps/backend/tests/functional/membership/member_administration.spec.ts#L336) · [member_session_revocation.spec.ts](../../apps/backend/tests/functional/membership/member_session_revocation.spec.ts)
