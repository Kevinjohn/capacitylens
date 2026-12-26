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
- Following [a decision](../settings/US-SET-19-company-admission.md), **Check again** updates the access state. An Owner or Admin's approval grants a missing membership if the person meets admission requirements. While the installation has one company, **Check again** retries a grant that failed if the recorded approver exists, and an operator approval or deleted approver can leave the person to join explicitly. With more than one company, neither is possible, because the approval does not record its company. An existing suspension requires restoration. The next screen follows the person's [membership and setup state](../account/US-ACCOUNT-09-limited-access.md#user-flow).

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
