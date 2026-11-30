# US-SET-19 — Approve or decline company admission

As an Owner or Admin, I want to approve or decline admission requests so that company access follows our admission rules.

**Status:** Current
**Access:** Admitted Owner or Admin with live invitation-management authority, outside View as member.
**Entry:** Team & access → Waiting for approval
**Documentation:** [Approve new people](../../docs-src/admin/invite-teammates.md#approve-new-people)
**Source:** [AdmissionRequestsPanel.tsx](../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx); [admission_decision_service.ts](../../apps/backend/app/services/admission/admission_decision_service.ts)

## Acceptance criteria

- **Waiting for approval** lists email, invited role when available, and **Declined** or **Approval revoked** when applicable. The card shows its explanation when it has requests, **Nobody is waiting for approval.** when empty, and **Retry** after a read failure.
- **Approve** is available on pending, declined and revoked rows. **Decline** is available on pending rows. Decisions send no notification. The applicant sees the result when they [check their access](../team/US-TEAM-05-request-admission.md).
- A confirmed decision refreshes the list. A returned refusal shows its message and refreshes the list. A thrown request failure shows the action error and leaves the list as it was.

## User flow

```mermaid
flowchart TD
  open["Open Team & access → Waiting for approval"] --> list{"What is listed?"}
  list -->|None| empty["Nobody is waiting for approval"]
  list -->|Read failed| retry["Retry"]
  retry --> list
  list -->|Requests present| decide["Approve a listed person or Decline a pending request"]
  decide -->|Saved| list
  decide -->|Refused| denied["Show refusal and refresh"]
  denied --> list
  decide -->|Request failed| error["Show action error"]
```

## Code flow

```mermaid
flowchart TD
  panel["TeamAccessView renders AdmissionRequestsPanel for real management access"] --> list["Read pending, rejected and revoked pages through AdmissionRequestsController.index"]
  list --> read["Sensitive read middleware and effective authentication; validate query and list as authenticated actor in pages of 100"]
  read -->|Actor is admitted and has live invitation authority| rows["Render available decisions from the complete list"]
  read -->|Read failed| retry["Render Retry"]
  retry --> list
  rows --> submit["teamAccessApi.decideAdmission sends selected user ID and decision"]
  submit --> controller["AdmissionDecisionsController.store validates route and body and reads the effective authenticated actor"]
  controller --> service["AdmissionDecisionService.decide passes actor and subject IDs to Account Admission"]
  service --> rules["Account Admission checks actor admission; admissionAuthorize checks live invitation and active-subject management authority"]
  rules -->|Allowed| save["Persist decision"]
  rules -->|Refused| refusal["Show decision refusal"]
  controller -->|Returned refusal| refusal
  save --> refresh["Invalidate exact scoped queue query"]
  refusal --> refresh
  refresh --> list
  submit -->|Throws| error["Show action error"]
```

See [Account admission](../REFERENCE.md#account-admission) for route details and the retained API revocation operation.

**Code references:** [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx#L196) · [AdmissionRequestsPanel.tsx](../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx#L28) · [teamAccessApi.ts](../../apps/frontend/src/account/teamAccessApi.ts#L167) · [admission_requests_controller.ts](../../apps/backend/app/controllers/admission_requests_controller.ts#L24) · [admission_decisions_controller.ts](../../apps/backend/app/controllers/admission_decisions_controller.ts#L18) · [admission_decision_service.ts](../../apps/backend/app/services/admission/admission_decision_service.ts#L24) · [admission rule callbacks](../../apps/backend/config/admission.ts#L22) · [admission_rule_service.ts](../../apps/backend/app/services/account_kit/admission_rule_service.ts#L54) · [admission.spec.ts](../../apps/backend/tests/functional/auth/admission.spec.ts#L184)
