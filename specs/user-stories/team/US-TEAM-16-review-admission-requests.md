# US-TEAM-16 — Review admission requests

As an Owner or Admin, I want to review the company’s admission queues so that I can find people who need access or a corrected decision.

**Status:** Current
**Access:** Admitted Owner or Admin with a confirmed address and live invitation-management authority, outside View as member.
**Entry:** Team & access → Waiting for approval
**Documentation:** [Approve new people](../../docs/admin/invite-teammates.md#approve-new-people)
**Source:** [AdmissionRequestsPanel.tsx](../../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx); [useAdmissionList.ts](../../../apps/frontend/src/components/team/useAdmissionList.ts)
**Coverage:** [Admission list tests](../../../apps/frontend/src/components/team/AdmissionRequestsPanel.test.tsx); [admission endpoint tests](../../../apps/backend/tests/functional/auth/admission.spec.ts)

## Acceptance criteria

- **Waiting for approval** shows separate lists in oldest-request-first order: **Asked for access**, **Declined** and **Needs re-approval**. Each heading appears while its list has requests or an earlier page; a row shows the email and invited role when available. The section explains the lists when requests exist and says **Nobody is waiting for approval.** when all are empty.
- Each status list has its own cursor and shows one Account Admission page of up to 25 requests. The **Showing** count and **Previous** and **Next** controls appear when another page is available; an emptied later page steps back. A search can return up to 49 matching requests in a page because the server retains whole package pages while collecting matches.
- **Search people waiting for approval** is an initially blank single-line search with a 200-character limit. It appears when the card has requests or an active search, and matches email addresses on the server, ignoring case. Typing pauses before the query is sent, and a changed search returns each status list to its first page. A tab or other control character is searched as a space. No matches show **Nobody waiting for approval matches “{query}”.** and **Clear search**, distinct from an empty queue. Clearing returns focus to the search field.
- A failed list read shows **Try again** and rereads the failed lists. The pending, declined and needs-re-approval decisions are described in [Approve or decline company admission](../settings/US-SET-19-company-admission.md).

## User flow

```mermaid
flowchart TD
  open["Open Team & access → Waiting for approval"] --> lists{"What is in the queues?"}
  lists -->|No requests| empty["See Nobody is waiting for approval"]
  lists -->|Read failed| retry["Select Try again"]
  retry --> lists
  lists -->|No search matches| clear["Choose Clear search to return to the first page"]
  clear --> lists
  lists -->|Requests present| browse["Review Asked for access, Declined and Needs re-approval"]
  browse --> search["Search by email or move through a status list with Previous and Next"]
  search --> lists
  browse --> decision["Choose Approve for any row or Decline for a pending request"]
  decision --> action["Follow Approve or decline company admission"]
```

## Code flow

```mermaid
flowchart TD
  access["TeamAccessView mounts AdmissionRequestsPanel for a resolved Owner or Admin outside View as member"] --> query["useAdmissionList reads one status page with the panel search and that list's cursor"]
  query --> route["GET /admission/requests runs sensitive middleware and admitted effective authentication"]
  route --> controller["AdmissionRequestsController.index validates status, search and cursor, then calls AdmissionDecisionService.listRequests"]
  controller --> allowed{"Account Admission confirms current admission and live invitation authority?"}
  allowed -->|No| failed["Show the read error and Try again"]
  failed --> query
  route -->|Refused| failed
  allowed -->|Yes| filter{"Is there search text?"}
  filter -->|No| page["Read one Account Admission page of up to 25 requests"]
  filter -->|Yes| matches["Retain all email matches from package pages until at least 25 matches or the queue ends"]
  matches --> rows
  page --> rows["Render this status page and its available cursor controls"]
  rows -->|Later page emptied| query
  rows -->|Choose action| decision["Approve or Decline delegates to the admission decision flow"]
```

See [Approve or decline company admission](../settings/US-SET-19-company-admission.md#code-flow) for decision effects and recovery.

**Code references:** [TeamAccessView.tsx](../../../apps/frontend/src/components/team/TeamAccessView.tsx) · [AdmissionRequestsPanel.tsx](../../../apps/frontend/src/components/team/AdmissionRequestsPanel.tsx) · [useAdmissionList.ts](../../../apps/frontend/src/components/team/useAdmissionList.ts) · [admission.ts routes](../../../apps/backend/start/routes/admission.ts#L36) · [admission_requests_controller.ts](../../../apps/backend/app/controllers/admission_requests_controller.ts#L25) · [admission_decision_service.ts](../../../apps/backend/app/services/admission/admission_decision_service.ts#L124) · [admission.spec.ts](../../../apps/backend/tests/functional/auth/admission.spec.ts)
