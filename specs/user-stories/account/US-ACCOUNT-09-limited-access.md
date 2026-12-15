# US-ACCOUNT-09 — Join after admission

As an admitted person without a company membership, I want to join the company so that I can open its planning data.

**Status:** Current
**Access:** Signed-in person with verified email and admission, when a company exists and the account has no membership row.
**Entry:** Join the company → Join company
**Documentation:** [Sign-in and access](../../docs/sign-in/index.md#when-you-see-a-limited-screen)
**Source:** [AccessScreens.tsx](../../../apps/frontend/src/auth/AccessScreens.tsx); [admission_membership_service.ts](../../../apps/backend/app/services/membership/admission_membership_service.ts)

## Acceptance criteria

- The limited screens show the signed-in email if available and offer **Sign out**. The first asks an unconfirmed person to [confirm their email](US-ACCOUNT-07-confirm-email.md), then shows [admission steps](../team/US-TEAM-05-request-admission.md) when required.
- **Join company** appears only when admitted and an existing company has no membership row for the person. An Owner or Admin's [approval](../settings/US-SET-19-company-admission.md) normally grants the membership itself, so this step remains for an operator approval (`admission:approve`) or other operator-granted admission that leaves no membership. If a manager's grant failed after approval, the next access check retries the grant. If the recorded approver's account was deleted before the retry, the person joins explicitly. A suspended member has a retained membership row. After admission, opening a company page with no active company shows **No company access** with the signed-in email, the generic message **Ask an admin for an invite to join an existing company.**, **Check again** and **Sign out**. An Owner or Admin needs to restore the membership. A vacant installation follows [first-company setup](../navigation/US-NAV-14-company-picker-setup.md).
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

## Code flow

```mermaid
flowchart TD
  bootstrap["AuthProvider calls fetchBootstrapAuthStatus for GET /api/v1/bootstrap"] --> bootstrapService["BootstrapService.read calls readSessionAndDirectory under limited withActor"]
  bootstrapService --> session["SessionService.readSessionGates reads confirmed address, admission and membership"]
  session --> retry["If admitted and missing a membership, retry a missed grant from a recorded manager when the approver still exists"]
  retry --> gate["parse bootstrap session and AuthProvider select the first applicable gate"]
  gate -->|Unconfirmed| verify["AccessScreen renders email confirmation"]
  gate -->|Admission incomplete| admission["AccessScreen renders AdmissionStep"]
  gate -->|Membership required| join["MembershipStep calls authApi.completeMembership"]
  gate -->|Setup required| setup["Render CompanySetup"]
  gate -->|No limited or setup gate| app["Open router"]
  app -->|Company page with no active company| recovery["AppEntryGate shows CompanyAccessRecovery with the email, Check again and Sign out"]
  recovery -->|Check again| bootstrap
  join --> memberService["MembershipsController.store uses admitted withActor and calls completeMembership"]
  memberService -->|Company exists and row missing| write["Grant invited assignable role or Viewer, write audit and advance revision"]
  memberService -->|Existing active row| refresh["Recheck session; existing membership was unchanged"]
  memberService -->|Suspended row| error["Show error in MembershipStep"]
  memberService -->|No company or other refusal| error
  join -->|Request fails| error
  write --> refresh
  refresh --> bootstrap
```

See [Account admission](../REFERENCE.md#account-admission) for the authenticated routes, [Restore a suspended member](../team/US-TEAM-15-restore-member.md) for restoration, and [Approve or decline company admission](../settings/US-SET-19-company-admission.md) for approval.

**Code references:** [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L77) · [fetchBootstrapAuthStatus](../../../apps/frontend/src/auth/fetchAuthStatus.ts#L105) · [Bootstrap route](../../../apps/backend/start/routes/bootstrap.ts#L8) · [BootstrapService.read](../../../apps/backend/app/services/auth/bootstrap_service.ts#L90) · [BootstrapService.readSessionAndDirectory](../../../apps/backend/app/services/auth/bootstrap_service.ts#L41) · [SessionService.readSessionGates](../../../apps/backend/app/services/auth/session_service.ts#L76) · [authResponse.ts](../../../apps/frontend/src/auth/authResponse.ts#L77) · [AccessScreens.tsx](../../../apps/frontend/src/auth/AccessScreens.tsx#L192) · [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L306) · [admission.ts](../../../apps/backend/start/routes/admission.ts#L36) · [memberships_controller.ts](../../../apps/backend/app/controllers/memberships_controller.ts#L18) · [admission_membership_service.ts](../../../apps/backend/app/services/membership/admission_membership_service.ts#L39) · [AppEntryGate.tsx](../../../apps/frontend/src/components/AppEntryGate.tsx#L24) · [CompanyAccessRecovery.tsx](../../../apps/frontend/src/components/company/CompanyAccessRecovery.tsx#L40) · [admission.spec.ts](../../../apps/backend/tests/functional/auth/admission.spec.ts#L222)
