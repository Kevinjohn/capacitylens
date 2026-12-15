# US-ACCOUNT-04 — Sign out of this browser

As a signed-in person, I want to sign out of this browser so that this session ends when I am done.

**Status:** Current
**Access:** Any signed-in person.
**Entry:** Account, limited account access screen, Set up your company, company access recovery or a signed-in invitation → Sign out
**Documentation:** [Account](../../docs/using/account.md)
**Source:** [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx); [AccessScreens.tsx](../../../apps/frontend/src/auth/AccessScreens.tsx)

## Acceptance criteria

- Selecting **Sign out** ends the current browser session. Company records and other sign-ins are preserved. From a signed-in invitation, it reopens the currently active link while signed out, including a newer invitation opened while sign-out is pending. If a tokenless fragment replaces the link while sign-out is pending, reload opens the invitation page without a bearer; it never restores the older link. Other entries return to sign-in. If the request fails while the current screen still owns the action, it shows an inline error and offers a retry.

## User flow

```mermaid
flowchart TD
  screen["Account, limited access, setup or company recovery"] --> out["Sign out"]
  invitation["Signed-in invitation page"] --> out
  out -->|Confirmed| ended["Current browser session ends"]
  out -->|Unconfirmed| retry["Show an error and allow retry"]
  ended -->|Current token is present| invite["Reopen the latest invitation while signed out"]
  ended -->|Tokenless replacement arrived while pending| invalid["Open invitation page without bearer; it says the link cannot be used"]
  ended -->|Other entry| reload["Page reloads to sign-in"]
```

## Code flow

```mermaid
flowchart TD
  entry["AccountView, AccessScreen, CompanySetup or CompanyAccessRecovery triggers auth.signOut"] --> request["signOutAndReload calls authApi.signOut"]
  invite["SignedInInvitationGate calls signOutAndReload with an invitation-specific reload"] --> request
  request --> current["SessionController.destroy reads the current sign-in through the raw web guard"]
  current -->|Valid sign-in| identified["Use this user ID and registry handle"]
  current -->|E_ACCOUNT_KIT_INVALID_SESSION| previous["Read stored user ID and previous handle from this browser session"]
  previous -->|Valid ID and handle, including after idle expiry| identified
  previous -->|No usable ID or handle| terminate["Account Kit terminates the browser session"]
  identified --> remove["Account Kit deletes the matching registry row for this sign-in"]
  remove --> terminate
  terminate --> ok["Return ok: true"]
  request -->|Unconfirmed| error["Show an inline error and allow retry"]
  ok --> cleanup["Best-effort clear query and planning state"]
  cleanup --> signal["Best-effort write non-secret invalidation marker for sibling tabs"]
  signal -->|Ordinary reload| reload["Reload this tab even if cleanup or notification failed"]
  signal -->|Signed-in invitation with current token| restore["Re-read current token, restore its fragment and reload"]
  signal -->|Tokenless replacement while request pending| missing["Reload invitation route without restoring an older bearer"]
```

**Code references:** [CompanyAccessRecovery](../../../apps/frontend/src/components/company/CompanyAccessRecovery.tsx#L16) · [SignedInInvitationGate](../../../apps/frontend/src/auth/SignedInInvitationGate.tsx#L63) · [Current invitation token](../../../apps/frontend/src/auth/useInvitationLink.ts#L36) · [Invitation token restore](../../../apps/frontend/src/auth/authEntryRoute.ts#L53) · [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx#L104) · [AccessScreens.tsx](../../../apps/frontend/src/auth/AccessScreens.tsx#L46) · [CompanySetup.tsx](../../../apps/frontend/src/auth/CompanySetup.tsx#L136) · [SignOutButton.tsx](../../../apps/frontend/src/auth/SignOutButton.tsx#L14) · [signOut.ts](../../../apps/frontend/src/auth/signOut.ts#L17) · [Cleanup and notification](../../../apps/frontend/src/auth/signOut.ts#L24) · [session_service.ts](../../../apps/backend/app/services/auth/session_service.ts#L119) · [Separate sign-ins](../../../apps/backend/tests/functional/auth/password_sessions.spec.ts#L69) · [Idle-expired registry cleanup](../../../apps/backend/tests/functional/auth/password_sessions.spec.ts#L278) · [Invitation replacement coverage](../../../apps/frontend/src/auth/AuthProvider.signedInInvitation.test.tsx#L1)
