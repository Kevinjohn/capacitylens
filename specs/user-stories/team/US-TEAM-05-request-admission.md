# US-TEAM-05 — Request company admission

As an eligible signed-in person, I want to request admission and check the decision so that I know when I can access the company.

**Status:** Current
**Access:** Signed-in person with a confirmed, allowed address who still needs approval and is eligible to request or waiting for a decision. This includes [open sign-up](../account/US-ACCOUNT-10-open-sign-up.md) and invitations that supplied no approval.
**Entry:** Waiting for access → Ask for access or Check again
**Documentation:** [Join your team](../../docs/using/join-your-team.md); [Sign-in and access](../../docs/sign-in/index.md#when-you-see-a-limited-screen)
**Source:** [AccessScreens.tsx](../../../apps/frontend/src/auth/AccessScreens.tsx); [admission_requests_controller.ts](../../../apps/backend/app/controllers/admission_requests_controller.ts)

## Acceptance criteria

- An invitation from an Owner or Admin normally supplies approval on acceptance. If the inviter has lost their authority by then, the invited person may still need to request admission, even with a membership already created.
- The limited screen shows a domain refusal first, then a decline or withdrawal. These states offer **Sign out** and the relevant access message. A decline reads **Your request to join this company was declined. Ask an Owner or Admin if you think this is a mistake.** A withdrawn approval reads **Your access to this company is paused. Ask an Owner or Admin to approve it again.**
- An eligible person sees **Ask for access** and **Check again**. Once requested, the waiting message and **Check again** remain. A failed request shows an error.
- Following [a decision](../settings/US-SET-19-company-admission.md), **Check again** updates the access state. An Owner or Admin's approval grants a missing membership if the person meets admission requirements. If that grant fails, **Check again** retries it while the recorded approver exists. An operator approval or deleted approver can leave the person to join explicitly. An existing suspension requires restoration. The next screen follows the person's [membership and setup state](../account/US-ACCOUNT-09-limited-access.md#user-flow).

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
  recheck -->|Admitted with active membership| app["Open the company"]
  recheck -->|Admitted with suspended membership| recovery["Ask an Owner or Admin to restore membership"]
  recheck -->|Admitted without a membership| next["Continue to the next access step"]
```

## Code flow

```mermaid
flowchart TD
  gate["AuthProvider renders AdmissionStep using the accepted admission summary"] --> state{"Domain, invitation or approval refusal?"}
  state -->|Yes| reason["AdmissionStep renders the first applicable refusal"]
  state -->|No| buttons["Offer Check again, and Ask for access only before request"]
  buttons -->|Ask for access| send["authApi.requestAdmission calls AdmissionRequestsController.store on the limited route"]
  send --> kit["Account Admission checks the session and admission state in its transaction and records an eligible request"]
  kit -->|Accepted| refresh["AuthProvider onRefresh checks GET /api/v1/bootstrap through fetchBootstrapAuthStatus in report-error mode"]
  kit -->|Refused| error["Show request error"]
  send -->|Request failed| error
  buttons -->|Check again| refresh
  refresh --> handoff["The resulting access decision determines the next screen"]
```

See [Join after admission](../account/US-ACCOUNT-09-limited-access.md#code-flow) for the session gates and membership write.

**Code references:** [AccessScreens.tsx](../../../apps/frontend/src/auth/AccessScreens.tsx#L142) · [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L310) · [fetchBootstrapAuthStatus](../../../apps/frontend/src/auth/fetchAuthStatus.ts#L59) · [Bootstrap route](../../../apps/backend/start/routes/bootstrap.ts#L8) · [BootstrapService](../../../apps/backend/app/services/auth/bootstrap_service.ts#L90) · [admission.ts](../../../apps/backend/start/routes/admission.ts#L36) · [admission_requests_controller.ts](../../../apps/backend/app/controllers/admission_requests_controller.ts#L20) · [admission.spec.ts](../../../apps/backend/tests/functional/auth/admission.spec.ts#L89)
