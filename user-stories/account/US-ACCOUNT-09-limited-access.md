# US-ACCOUNT-09 — Join after admission

As an admitted person without a company membership, I want to join the company so that I can open its planning data.

**Status:** Current
**Access:** Signed-in person at the Account access gate. Joining requires verified email, admission and an existing company with no membership row for this account.
**Entry:** Account access → Join company when offered
**Documentation:** [Sign-in and access](../../docs-src/sign-in/index.md#when-you-see-a-limited-screen)
**Source:** [AccessScreens.tsx](../../apps/frontend/src/auth/AccessScreens.tsx); [admission_membership_service.ts](../../apps/backend/app/services/membership/admission_membership_service.ts)

## Acceptance criteria

- The screen shows the signed-in email if available and offers **Sign out**. It first asks an unconfirmed person to [confirm their email](US-ACCOUNT-07-confirm-email.md), then shows [admission steps](../team/US-TEAM-05-request-admission.md) when required.
- **Join company** appears only when admitted and an existing company has no membership row for the person. An inactive membership blocks company access and requires management action to restore. A vacant installation follows [first-company setup](../navigation/US-NAV-14-company-picker-setup.md).
- **Join company** grants the role from invitation evidence if assignable, or Viewer otherwise, and checks access again. A refused or failed request shows an error.

## User flow

```mermaid
flowchart TD
  screen["Check the current Account access step"] -->|Email unconfirmed| verify["Confirm email"]
  screen -->|Admission incomplete| admission["Follow the admission instructions"]
  screen -->|Admitted and no membership in the existing company| join["Select Join company"]
  screen -->|Admitted and setup required| setup["Follow Set up your company when offered"]
  screen -->|Membership suspended| suspended["Company data stays closed; ask an Owner or Admin"]
  join -->|Accepted| open["Recheck access and open the company"]
  join -->|Refused or unavailable| error["Read the error"]
  screen --> out["Sign out"]
```

## Code flow

```mermaid
flowchart TD
  session["SessionController.show reads admission and membership state under limited withActor"] --> gate["readAuthResponse and AuthProvider select the first applicable gate"]
  gate -->|Unconfirmed| verify["AccessScreen renders email confirmation"]
  gate -->|Admission incomplete| admission["AccessScreen renders AdmissionStep"]
  gate -->|Membership required| join["MembershipStep calls authApi.completeMembership"]
  gate -->|Setup required| setup["Render CompanySetup"]
  gate -->|No limited or setup gate| app["Open router; company access still requires an active membership"]
  join --> service["MembershipsController.store uses admitted withActor and calls completeMembership"]
  service -->|Company exists and row missing| write["Grant invited assignable role or Viewer, write audit and advance revision"]
  service -->|Existing active row| refresh["Recheck session; existing membership was unchanged"]
  service -->|No company, suspended or other refusal| error["Show error in MembershipStep"]
  join -->|Request fails| error
  write --> refresh
  refresh --> session
```

See [Account admission](../REFERENCE.md#account-admission) for the authenticated routes, and [Change a member’s access](../team/US-TEAM-06-change-membership.md) for restoration.

**Code references:** [session_service.ts](../../apps/backend/app/services/auth/session_service.ts#L53) · [authResponse.ts](../../apps/frontend/src/auth/authResponse.ts#L74) · [AccessScreens.tsx](../../apps/frontend/src/auth/AccessScreens.tsx#L192) · [AuthProvider.tsx](../../apps/frontend/src/auth/AuthProvider.tsx#L305) · [admission.ts](../../apps/backend/start/routes/admission.ts#L36) · [memberships_controller.ts](../../apps/backend/app/controllers/memberships_controller.ts#L18) · [admission_membership_service.ts](../../apps/backend/app/services/membership/admission_membership_service.ts#L37) · [admission.spec.ts](../../apps/backend/tests/functional/auth/admission.spec.ts#L198)
