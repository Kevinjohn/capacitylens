# US-SET-19 — Approve or decline company admission

As an Owner or Admin, I want to approve or decline admission requests so that company access follows our admission rules.

**Status:** Current
**Access:** Admitted Owner or Admin with live invitation-management authority, outside View as member.
**Entry:** Team & access → Waiting for approval
**Documentation:** [Approve new people](../../docs-src/admin/invite-teammates.md#approve-new-people)
**Source:** [AdmissionRequestsPanel.tsx](../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx); [admission_decision_service.ts](../../apps/backend/app/services/admission/admission_decision_service.ts)

## Acceptance criteria

- **Waiting for approval** lists email, invited role when available, and **Declined** or **Needs re-approval** when applicable. The card shows its explanation when it has requests, **Nobody is waiting for approval.** when empty, and **Retry** after a read failure.
- **Approve** is available on pending, declined and revoked rows. **Decline** is available on pending rows. Decisions send no notification. The applicant sees the result when they [check their access](../team/US-TEAM-05-request-admission.md).
- **Approve** also grants the company membership with the recorded invitation role when assignable (Viewer, Editor or Admin), or Viewer, and records `admission.completed` naming the approver. The granted member appears in **Members**. A confirmed and admitted person with an active membership enters on **Check again**. An unconfirmed person still needs to confirm their address. No membership is granted before a company exists, while Account Admission still refuses the person (for example a refused domain), or when any membership row exists: a suspended membership stays suspended. If the grant fails, the approval stands and the person's next access check makes the same grant, again naming the approver, so they still enter without the [Join company](../account/US-ACCOUNT-09-limited-access.md) step. If the approver's account was deleted in between, the person joins through that step instead, with the same role.
- A confirmed **Approve** refreshes the shared team query (`teamQueryOptions`), updating both **Waiting for approval** and **Members**. A confirmed **Decline** updates the cached request in place when the shared team query is settled and healthy (or refreshes it otherwise). A returned refusal shows its message and refreshes the shared query. If the selected decision is no longer allowed for the current approval state, the panel shows **Account request rejected.** A thrown request failure shows the action error and leaves the list as it was.

## User flow

```mermaid
flowchart TD
  open["Open Team & access → Waiting for approval"] --> list{"What is listed?"}
  list -->|None| empty["Nobody is waiting for approval"]
  list -->|Read failed| retry["Retry"]
  retry --> list
  list -->|Requests present| decide["Approve a listed person or Decline a pending request"]
  decide -->|Saved| list
  decide -->|Approval grants membership| members["The person appears in Members and enters after confirming email and rechecking access"]
  decide -->|Approval leaves membership unchanged| existing["Existing suspensions still require restoration"]
  decide -->|Refused| denied["Show refusal and refresh"]
  denied --> list
  decide -->|Request failed| error["Show action error"]
```

## Code flow

```mermaid
flowchart TD
  panel["TeamAccessView renders AdmissionRequestsPanel for real management access"] --> list["Read pending, rejected and revoked admission requests from the shared GET /team query (TeamController.show)"]
  list --> read["Sensitive read middleware and effective authentication; TeamService.read reads the company-wide member directory, open invitations and AdmissionDecisionService.listAllRequests"]
  read -->|Actor is admitted and has live invitation authority| rows["Render available decisions from the complete list"]
  read -->|Read failed| retry["Render Retry"]
  retry --> list
  rows --> submit["teamAccessApi.decideAdmission sends selected user ID and decision"]
  submit --> controller["AdmissionDecisionsController.store validates route and body and reads the effective authenticated actor"]
  controller --> service["AdmissionDecisionService.decide supplies actor and subject IDs and rechecks the raw web credential inside the Account Admission transaction"]
  service --> rules["Account Admission checks actor admission; admissionAuthorize checks live invitation and active-subject management authority"]
  rules -->|Allowed| save["Persist decision"]
  rules -->|Forbidden or unknown target| refusal["Show decision refusal"]
  rules -->|Invalid approval transition| conflict["Return E_ADMISSION_INVALID_TRANSITION; browser shows Account request rejected."]
  conflict --> refresh
  controller -->|Returned refusal| refusal
  save -->|Approve| grant["AdmissionDecisionService runs AdmissionMembershipService.grantMembershipOnApproval in its own transaction"]
  grant -->|Company exists, person admitted, no membership row| membership["Grant invited invitable role or Viewer, audit admission.completed with the approver, advance planning revision"]
  grant -->|No company, not admitted or any membership row| refresh
  grant -->|Grant failed| logged["Log ADMISSION_MEMBERSHIP_GRANT_FAILED; the approval stands and the person's next session read retries the grant, or, if the approver has since been deleted, logs ADMISSION_MEMBERSHIP_RETRY_APPROVER_DELETED and leaves the membership step"]
  membership --> refresh
  logged --> refresh
  save -->|Decline| patchDecline["Update cached request to rejected in place when healthy and idle, else invalidate shared team query"]
  patchDecline -->|Fallback| refresh["Invalidate exact shared team query"]
  refusal --> refresh
  refresh --> list
  submit -->|Throws| error["Show action error"]
```

See [Account admission](../REFERENCE.md#account-admission) for route details.

**Code references:** [Admission error messages](../../apps/frontend/src/lib/errorMessage.ts#L73) · [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx) · [AdmissionRequestsPanel.tsx](../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx) · [teamAccessApi.ts](../../apps/frontend/src/account/teamAccessApi.ts) · [team_controller.ts](../../apps/backend/app/controllers/team_controller.ts) · [team_service.ts](../../apps/backend/app/services/membership/team_service.ts) · [admission_decisions_controller.ts](../../apps/backend/app/controllers/admission_decisions_controller.ts) · [admission_decision_service.ts](../../apps/backend/app/services/admission/admission_decision_service.ts) · [admission_membership_service.ts](../../apps/backend/app/services/membership/admission_membership_service.ts) · [admission rule callbacks](../../apps/backend/config/admission.ts) · [admission_rule_service.ts](../../apps/backend/app/services/account_kit/admission_rule_service.ts) · [admission.spec.ts](../../apps/backend/tests/functional/auth/admission.spec.ts) · [team.spec.ts](../../apps/backend/tests/functional/auth/team.spec.ts)
