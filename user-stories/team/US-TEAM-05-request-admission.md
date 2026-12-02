# US-TEAM-05 — Request company admission

As an eligible signed-in person, I want to request admission and check the decision so that I know when I can access the company.

**Status:** Current
**Access:** Signed-in person with a confirmed, allowed address who joined without an Owner or Admin's invitation ([open sign-up](../account/US-ACCOUNT-10-open-sign-up.md) or an operator invitation), eligible to request or waiting for approval.
**Entry:** Waiting for access → Ask for access or Check again
**Documentation:** [Join your team](../../docs-src/using/join-your-team.md); [Sign-in and access](../../docs-src/sign-in/index.md#when-you-see-a-limited-screen)
**Source:** [AccessScreens.tsx](../../apps/frontend/src/auth/AccessScreens.tsx); [admission_requests_controller.ts](../../apps/backend/app/controllers/admission_requests_controller.ts)

## Acceptance criteria

- A person who accepted an Owner or Admin's invitation never sees this screen: acceptance records the inviter's approval.
- The limited screen shows a domain refusal first, then a decline or withdrawal. These states offer **Sign out** and the relevant access message. A decline reads **Your request to join this company was declined. Ask an Owner or Admin if you think this is a mistake.** A withdrawn approval reads **Your access to this company is paused. Ask an Owner or Admin to approve it again.**
- An eligible person sees **Ask for access** and **Check again**. Once requested, the waiting message and **Check again** remain. A failed request shows an error.
- Following [a decision](../settings/US-SET-19-company-admission.md), **Check again** updates the access state. An Owner or Admin's approval also grants the membership, so **Check again** opens the company; if that grant failed, **Check again** grants it. After an operator approval, the next step depends on their [current membership or installation setup](../account/US-ACCOUNT-09-limited-access.md#user-flow).

## User flow

```mermaid
flowchart TD
  screen["Read current status on Waiting for access"] -->|Domain refused, declined or withdrawn| reason["Read the relevant instruction"]
  screen -->|Eligible to ask| request["Ask for access"]
  screen -->|Eligible or waiting| check["Check again"]
  request -->|Accepted| recheck["Refresh status"]
  request -->|Refused or failed| error["Show request error"]
  check --> recheck
  recheck -->|Still limited| screen
  recheck -->|Approved by an Owner or Admin| app["Open the company"]
  recheck -->|Admitted without a membership| next["Continue to the next access step"]
```

## Code flow

```mermaid
flowchart TD
  gate["AuthProvider renders AdmissionStep using the accepted admission summary"] --> state{"Domain or approval refusal?"}
  state -->|Yes| reason["AdmissionStep renders the first applicable refusal"]
  state -->|No| buttons["Offer Check again, and Ask for access only before request"]
  buttons -->|Ask for access| send["authApi.requestAdmission calls AdmissionRequestsController.store on the limited route"]
  send --> kit["Account Admission receives raw web.current and checks or records the request"]
  kit -->|Accepted| refresh["AuthProvider onRefresh checks the session in report-error mode"]
  kit -->|Refused| error["Show request error"]
  send -->|Request failed| error
  buttons -->|Check again| refresh
  refresh --> handoff["The resulting access decision determines the next screen"]
```

See [Join after admission](../account/US-ACCOUNT-09-limited-access.md#code-flow) for the session gates and membership write.

**Code references:** [AccessScreens.tsx](../../apps/frontend/src/auth/AccessScreens.tsx#L142) · [AuthProvider.tsx](../../apps/frontend/src/auth/AuthProvider.tsx#L306) · [admission.ts](../../apps/backend/start/routes/admission.ts#L36) · [admission_requests_controller.ts](../../apps/backend/app/controllers/admission_requests_controller.ts#L20) · [admission.spec.ts](../../apps/backend/tests/functional/auth/admission.spec.ts#L89)
