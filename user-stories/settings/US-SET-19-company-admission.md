# US-SET-19 — Approve or decline company admission

As an Owner or Admin, I want to approve or decline admission requests so that company access follows our admission rules.

**Status:** Current
**Access:** Admitted Owner or Admin with a confirmed address and live invitation-management authority, outside View as member.
**Entry:** Team & access → Waiting for approval
**Documentation:** [Approve new people](../../docs-src/admin/invite-teammates.md#approve-new-people)
**Source:** [AdmissionRequestsPanel.tsx](../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx); [admission_decision_service.ts](../../apps/backend/app/services/admission/admission_decision_service.ts)

## Acceptance criteria

- **Waiting for approval** lists each status on its own, oldest request first: **Asked for access** (pending), **Declined** and **Needs re-approval** (revoked), each heading shown only while its list has requests. A row shows the email and the invited role when available. The card shows its explanation when it has requests, **Nobody is waiting for approval.** when empty, and **Try again** after a read failure, which reads the failed lists again.
- Each list shows one server page of 25 requests. While a list has another page, its footer shows **Showing 25** with **Previous** and **Next**; the footer is hidden on a first page with nothing after it. When a decision leaves a later page empty, that list steps back a page.
- One search field (**Search people waiting for approval**), shown while the card has requests or a search, matches email addresses on the server after typing pauses, ignoring case, and returns every list to its first page. A tab or other control character in the search is searched as a space. A search with no match shows **Nobody waiting for approval matches** with **Clear search**, distinct from the empty card. A searched page can hold more than 25 requests, because the server reads Account Admission's pages until it has a page of matches.
- **Approve** is available on pending, declined and revoked rows. **Decline** is available on pending rows. Decisions send no notification. The applicant sees the result when they [check their access](../team/US-TEAM-05-request-admission.md).
- **Approve** also grants the company membership with the recorded invitation role when assignable (Viewer, Editor or Admin), or Viewer, and records `admission.completed` naming the approver. The granted member appears in **Members**. A confirmed and admitted person with an active membership enters on **Check again**. An unconfirmed person still needs to confirm their address. No membership is granted before a company exists, while Account Admission still refuses the person (for example a refused domain), or when any membership row exists: a suspended membership stays suspended. If the grant fails, the approval stands and the person's next access check makes the same grant, again naming the approver, so they still enter without the [Join company](../account/US-ACCOUNT-09-limited-access.md) step. If the approver's account was deleted in between, the person joins through that step instead, with the same role.
- A confirmed decision or a returned refusal reads the admission request lists, the shared team query (`teamQueryOptions`) and the member lists again, so a declined request moves to **Declined** and an approved person appears in **Members**. A returned refusal also shows its message. If the selected decision is no longer allowed for the current approval state, the panel shows **Account request rejected.** A thrown request failure shows the action error and leaves the lists as they were. **Approve access** on a member row reads the admission request lists again too.

## User flow

```mermaid
flowchart TD
  open["Open Team & access → Waiting for approval"] --> list{"What is listed?"}
  list -->|None| empty["Nobody is waiting for approval"]
  list -->|Read failed| retry["Retry"]
  retry --> list
  list -->|Requests present| browse["Search by email, or page a list with Previous and Next"]
  browse --> list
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
  panel["TeamAccessView renders AdmissionRequestsPanel for real management access"] --> list["useAdmissionList reads one page per status (pending, rejected, revoked) with the panel's search and the list's cursor from GET /admission/requests, keyed by user, company and view-as generation"]
  list --> read["Sensitive read middleware and admitted effective authentication; AdmissionRequestsController.index validates status, search and cursor; AdmissionDecisionService.listRequests reads one Account Admission page of 25, or with a search filters its pages by email until it has 25 matches or the listing ends"]
  read -->|Actor is admitted and has live invitation authority| rows["Render the page of each list with its decisions and cursor footer"]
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
  save -->|Decline| refresh["Invalidate the admission request lists, the exact shared team query and the member lists"]
  refusal --> refresh
  refresh --> list
  submit -->|Throws| error["Show action error"]
```

See [Account admission](../REFERENCE.md#account-admission) for route details.

**Code references:** [Admission error messages](../../apps/frontend/src/lib/errorMessage.ts#L73) · [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx) · [AdmissionRequestsPanel.tsx](../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx) · [useAdmissionList.ts](../../apps/frontend/src/components/team/useAdmissionList.ts) · [teamAccessApi.ts](../../apps/frontend/src/account/teamAccessApi.ts) · [admission_requests_controller.ts](../../apps/backend/app/controllers/admission_requests_controller.ts) · [admission_decisions_controller.ts](../../apps/backend/app/controllers/admission_decisions_controller.ts) · [admission_decision_service.ts](../../apps/backend/app/services/admission/admission_decision_service.ts) · [admission_membership_service.ts](../../apps/backend/app/services/membership/admission_membership_service.ts) · [admission rule callbacks](../../apps/backend/config/admission.ts) · [admission_rule_service.ts](../../apps/backend/app/services/account_kit/admission_rule_service.ts) · [admission.spec.ts](../../apps/backend/tests/functional/auth/admission.spec.ts)
