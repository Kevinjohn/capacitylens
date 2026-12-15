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

## Code flow

```mermaid
flowchart TD
  ROOT["main mounts AuthProvider and starts planning refresh subscription"] --> AUTH{"useAuthStatus calls fetchBootstrapAuthStatus for GET /api/v1/bootstrap"}
  AUTH -->|Checking| AUTHLOAD["AuthLoading"]
  AUTH -->|Boot error| RETRY["AuthError offers Try again"]
  AUTH -->|Checking or failed at /invitation| PENDING["usePendingInvitationFragment takes and strips replacement proofs before either invitation screen mounts"]
  AUTH -->|Invitation address after check| INVITE["SignInGate mounts InvitationRoute, or AuthProvider opens SignedInInvitationGate"]
  AUTH -->|Permitted reset or verification path| RECOVER["AuthProvider lets the router mount ResetPassword or VerifyEmail"]
  RETRY --> AUTH
  AUTH -->|Ordinary sign-in, access or setup needed| ACCESS["AuthProvider renders applicable gate"]
  AUTH -->|Accessible protected page| READY["Cold boot publishes the validated bootstrap company directory; company access starts planning read"]
  AUTH -->|Accessible protected page| ROUTE["Router mounts AppShell"]
  ROUTE --> DIRECTORY["AppShell consumes the bootstrap directory; useCompanySummaries reads only if it is not seeded"]
  DIRECTORY -->|Ambiguous, or company required and unavailable| RECOVERY["AppEntryGate renders CompanyAccessRecovery: Loading while unresolved, otherwise the recovery card"]
  DIRECTORY -->|Ordinary read failure with company still selected| MAIN
  RECOVERY -->|Check again invalidates memberships and calls refreshAuth| AUTH
  DIRECTORY -->|Eligible Account without active company| MAIN
  DIRECTORY -->|Complete sole membership or valid joined-company handoff| SELECT["useSingleCompanyReload or useJoinedCompanyHandoff enters company"]
  SELECT --> PERM["PermissionProvider checks directory and role; planningRefresh starts company read on selection"]
  ROUTE -->|Initial hydration pending| HYDRATE["AppEntryGate returns full-page PageLoadingState"]
  PERM --> MAIN{"GatedMain projection transitioning or pending lazy content?"}
  MAIN -->|Projection changing| LOADER["AppShellLoader renders ContentLoadingState"]
  MAIN -->|Lazy route pending| LOADER
  MAIN -->|No| OUTLET{"Render Outlet and check destination access"}
  OUTLET -->|Schedule, allowed Overview or Time off| DATE{"CompanyDateRoute reads date and planning phase"}
  OUTLET -->|Other allowed child| PAGE["Render lazy route content"]
  DATE -->|Date present| PAGE
  DATE -->|Date missing and read pending| DATEWAIT["CompanyDateRoute renders its Loading status paragraph"]
  DATE -->|Date missing and read failed| NONE["No child content; GatedMain shows planning alert"]
```

The no-company shell permits Account where eligible. A confirmed ambiguous directory blocks even that entry. See [Check the current session](../account/US-ACCOUNT-08-session-verification.md#code-flow) for session-read recovery and [US-NAV-04](US-NAV-04-persist-error-banner.md#code-flow) for planning notices.

**Code references:** [Pending invitation fragment](../../../apps/frontend/src/auth/useInvitationLink.ts#L20) · [AuthProvider.tsx:126](../../../apps/frontend/src/auth/AuthProvider.tsx#L126) · [fetchBootstrapAuthStatus](../../../apps/frontend/src/auth/fetchAuthStatus.ts#L105) · [Bootstrap route](../../../apps/backend/start/routes/bootstrap.ts#L8) · [BootstrapService](../../../apps/backend/app/services/auth/bootstrap_service.ts) · [useCompanySummaries.ts:118](../../../apps/frontend/src/auth/useCompanySummaries.ts#L118) · [companyEntry.ts:67](../../../apps/frontend/src/components/app-shell/companyEntry.ts#L67) · [CompanyAccessRecovery.tsx:20](../../../apps/frontend/src/components/company/CompanyAccessRecovery.tsx#L20) · [CompanyAccessRecovery.tsx:40](../../../apps/frontend/src/components/company/CompanyAccessRecovery.tsx#L40) · [PermissionProvider.tsx:51](../../../apps/frontend/src/auth/PermissionProvider.tsx#L51) · [planningRefresh.ts:7](../../../apps/frontend/src/store/planningRefresh.ts#L7) · [router.tsx:96](../../../apps/frontend/src/router.tsx#L96) · [AuthProvider.tsx:82](../../../apps/frontend/src/auth/AuthProvider.tsx#L82) · [main.tsx:25](../../../apps/frontend/src/main.tsx#L25) · [Loading states](../../../apps/frontend/src/components/common/LoadingState.tsx#L32) · [AppShell.tsx:222](../../../apps/frontend/src/components/AppShell.tsx#L222) · [AppEntryGate.tsx:24](../../../apps/frontend/src/components/AppEntryGate.tsx#L24) · [AppShell.tsx:159](../../../apps/frontend/src/components/AppShell.tsx#L159)
