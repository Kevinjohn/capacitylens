# US-SET-19 — Approve or decline company admission

As an Owner or Admin, I want to approve or decline admission requests so that company access follows our admission rules.

**Status:** Current
**Access:** Admitted Owner or Admin with a confirmed address and live invitation-management authority, outside View as member.
**Entry:** Team & access → Waiting for approval
**Documentation:** [Approve new people](../../docs/admin/invite-teammates.md#approve-new-people)
**Source:** [AdmissionRequestsPanel.tsx](../../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx); [admission_decision_service.ts](../../../apps/backend/app/services/admission/admission_decision_service.ts)

## Acceptance criteria

- Use [Review admission requests](../team/US-TEAM-16-review-admission-requests.md) to find the person by email in **Asked for access**, **Declined** or **Needs re-approval**.
- **Approve** is available on pending, declined and revoked rows. **Decline** is available on pending rows. Decisions send no notification. The applicant sees the result when they [check their access](../team/US-TEAM-05-request-admission.md).
- **Approve** also grants the company membership with the recorded invitation role when assignable (Viewer, Editor or Admin), or Viewer, and records `admission.completed` naming the approver. The granted member appears in **Members**. A confirmed and admitted person with an active membership enters on **Check again**. An unconfirmed person still needs to confirm their address. No membership is granted before a company exists, while Account Admission still refuses the person (for example a refused domain), or when any membership row exists: a suspended membership stays suspended. If the grant fails, the approval stands and the person's next access check makes the same grant, again naming the approver, so they still enter without the [Join company](../account/US-ACCOUNT-09-limited-access.md) step. If the approver's account was deleted in between, the person joins through that step instead, with the same role.
- A confirmed decision or a returned refusal reads the admission request lists, the shared team query (`teamQueryOptions`) and the member lists again, so a declined request moves to **Declined** and an approved person appears in **Members**. A returned refusal also shows its message. If the selected decision is no longer allowed for the current approval state, the panel shows **Account request rejected.** A thrown request failure shows the action error and leaves the lists as they were. **Approve access** on a member row reads the admission request lists again too.

## User flow

```mermaid
flowchart TD
  list["Find the person in Waiting for approval"] --> decide["Approve a listed person or Decline a pending request"]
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
  rows["AdmissionRequestsPanel has a row from the admission list"] --> submit["AdmissionRequestsPanel calls admissionDecision.mutateAsync with the selected user ID and decision"]
  submit --> controller["AdmissionDecisionsController.store validates route and body and reads the effective authenticated actor"]
  controller --> service["AdmissionDecisionService.decide supplies actor and subject IDs and rechecks the live web credential and confirmed account inside the Account Admission transaction"]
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
  save -->|Decline| refresh["Invalidate the admission request lists, the exact shared team query and the member lists"]
  refusal --> refresh
  refresh --> rows
  submit -->|Throws| error["Show action error"]
```

The read path is in [Review admission requests](../team/US-TEAM-16-review-admission-requests.md#code-flow). See [Account admission](../REFERENCE.md#account-admission) for route details.

**Code references:** [Admission error messages](../../../apps/frontend/src/lib/errorMessage.ts#L75) · [TeamAccessView.tsx](../../../apps/frontend/src/components/team/TeamAccessView.tsx) · [AdmissionRequestsPanel.tsx](../../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx) · [Approve access on a member row](../../../apps/frontend/src/components/team/createMemberMutations.ts) · [admission_decisions_controller.ts](../../../apps/backend/app/controllers/admission_decisions_controller.ts) · [admission_decision_service.ts](../../../apps/backend/app/services/admission/admission_decision_service.ts) · [admission_membership_service.ts](../../../apps/backend/app/services/membership/admission_membership_service.ts) · [admission rule callbacks](../../../apps/backend/config/admission.ts) · [admission_rule_service.ts](../../../apps/backend/app/services/account_kit/admission_rule_service.ts) · [admission.spec.ts](../../../apps/backend/tests/functional/auth/admission.spec.ts)
