# US-NAV-03 — Wait for the requested page

As a company member, I want to see when the requested page is still loading so that I can tell that its data or access is being checked.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Opening or reloading a company page, or starting or ending View as member

**Documentation:** [Open the company workspace](../../docs/using/read-the-schedule.md#open-the-company-workspace)

**Source:** [AppShell.tsx](../../../apps/frontend/src/components/AppShell.tsx)

## Acceptance criteria

- The session check runs before the router and can offer **Try again** if the result is unknown. Once company access passes, a separate loading screen covers initial shell hydration and company-directory selection. An ambiguous directory blocks entry. If a destination requires a company and none is selected, a failed or incomplete directory read or a confirmed lack of access shows **No company access** with the signed-in email, its own message, **Check again** to recheck the directory and session and **Sign out**. An ordinary directory failure keeps an existing selected company. Eligible Account access can proceed without a selected company when the directory is unambiguous.
- A fixed invitation address opens the applicable invitation screen after session verification, ahead of the normal access and setup screens. Replacement links opened while verification is checking or has failed are taken from the address bar. Retrying retains the latest invitation. Follow [Check my invitation link](../team/US-TEAM-04-accept-invitation.md) and the [emailed recovery cases](../REFERENCE.md#emailed-account-links) for password reset and email confirmation.
- The company shell shows a loader while View as member is starting or ending and while a lazy page loads. Route-specific permission or feature checks still apply.
- Schedule, Capacity Overview and Time off wait for the authoritative company date. An initial failed planning read leaves that content absent and the shell displays the [planning alert](US-NAV-04-persist-error-banner.md). Ordinary lazy pages follow their own guards.

## User flow

```mermaid
flowchart TD
  OPEN["Open or reload a protected page"] --> AUTH{"Session check"}
  AUTH -->|Ordinary address requiring sign-in, access or setup| ACCESS["Sign in or complete the access step shown"]
  AUTH -->|Could not check| RETRY["Select Try again to recheck the session"]
  RETRY --> AUTH
  AUTH -->|Invitation address after session check| INVITE["Open the applicable invitation screen with the latest invitation link"]
  AUTH -->|Other emailed link allowed in this session state| RECOVER["Continue password reset or email confirmation"]
  AUTH -->|Company access passes on a protected page| DIR{"Company entry"}
  DIR -->|Initial or pending read| LOAD["Loading remains visible"]
  DIR -->|Ambiguous, or company required and unavailable| RECOVERY["Read No company access, then Check again or Sign out"]
  RECOVERY -->|Check again| AUTH
  DIR -->|Eligible Account without a company| ACCOUNT["Open Account"]
  DIR -->|Company selected| SHELL["Requested page may wait for permissions, projection or page code"]
  SHELL --> DATE{"Does the destination need the company date?"}
  DATE -->|Date available or unnecessary| PAGE["Display the requested page"]
  DATE -->|Read pending| WAIT["Keep showing Loading"]
  DATE -->|Initial read fails| NOTICE["Planning alert appears without the Schedule, Overview or Time off content"]
```
