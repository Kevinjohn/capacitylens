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
- **Approve** also grants the company membership with the recorded invitation role when assignable (Viewer, Editor or Admin), or Viewer, and records `admission.completed` naming the approver. The granted member appears in **Members**. A confirmed and admitted person with an active membership enters on **Check again**. An unconfirmed person still needs to confirm their address. No membership is granted before a company exists, while Account Admission still refuses the person (for example a refused domain), or when any membership row exists: a suspended membership stays suspended. If the grant fails, the approval stands. While the installation has one company, the person's next access check makes the same grant, again naming the approver, so they still enter without the [Join company](../account/US-ACCOUNT-09-limited-access.md) step. With more than one company nothing is granted then, because the approval does not record its company, and the server logs a warning. If the installation has one company and the approver's account was deleted in between, the person joins through that step instead, with the same role.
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
