# US-ACCOUNT-09 — Join after admission

As an admitted person without a company membership, I want to join the company so that I can open its planning data.

**Status:** Current
**Access:** Signed-in person with verified email and admission, when a company exists and the account has no membership row.
**Entry:** Join the company → Join company
**Documentation:** [Sign-in and access](../../docs/sign-in/index.md#when-you-see-a-limited-screen)
**Source:** [AccessScreens.tsx](../../../apps/frontend/src/auth/AccessScreens.tsx); [admission_membership_service.ts](../../../apps/backend/app/services/membership/admission_membership_service.ts)

## Acceptance criteria

- The limited screens show the signed-in email if available and offer **Sign out**. The first asks an unconfirmed person to [confirm their email](US-ACCOUNT-07-confirm-email.md), then shows [admission steps](../team/US-TEAM-05-request-admission.md) when required.
- **Join company** appears only when admitted and an existing company has no membership row for the person. An Owner or Admin's [approval](../settings/US-SET-19-company-admission.md) normally grants the membership itself, so this step remains for an operator approval (`admission:approve`) or other operator-granted admission that leaves no membership. It is refused while the installation has more than one company, because the person cannot choose which to join. If a manager's approval granted no membership, the next access check retries the grant while the installation has one company; with more than one it grants nothing, because the approval does not record its company. If the recorded approver's account was deleted before the retry, the person joins explicitly. A suspended member has a retained membership row. After admission, opening a company page with no active company shows **No company access** with the signed-in email, the generic message **Ask an admin for an invite to join an existing company.**, **Check again** and **Sign out**. An Owner or Admin needs to restore the membership. A vacant installation follows [first-company setup](../navigation/US-NAV-14-company-picker-setup.md).
- **Join company** grants the role from invitation evidence if assignable, or Viewer otherwise, and checks access again. A refused or failed request shows an error.

## User flow

```mermaid
flowchart TD
  screen["Check the sign-in result"] -->|Email unconfirmed| verify["Confirm email"]
  screen -->|Admission incomplete| admission["Follow the admission instructions"]
  screen -->|Admitted and no membership in the existing company| join["On Join the company, select Join company"]
  screen -->|Admitted and setup required| setup["Follow Set up your company when offered"]
  screen -->|Admitted with suspended membership| shell["Open a company page with no active company"]
  shell --> suspended["Read No company access and ask an Owner or Admin to restore access"]
  suspended -->|Check again after restoration| open
  suspended --> out
  join -->|Accepted| open["Recheck access and open the company"]
  join -->|Refused or unavailable| error["Read the error"]
  verify --> out["Sign out"]
  admission --> out
  join --> out
  setup --> out
```
