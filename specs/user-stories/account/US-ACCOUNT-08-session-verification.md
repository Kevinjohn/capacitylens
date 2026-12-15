# US-ACCOUNT-08 — Retry session verification

As a person whose session could not be checked, I want to retry verification so that I can continue when the service is available.

**Status:** Current
**Access:** Person whose session verification failed.
**Entry:** Session verification error → Try again
**Documentation:** [Sign-in and access](../../docs/sign-in/index.md)
**Source:** [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx); [fetchAuthStatus.ts](../../../apps/frontend/src/auth/fetchAuthStatus.ts)

## Acceptance criteria

- **Unable to verify your session** shows the failure message and offers **Try again**. Retrying shows the loading screen, which announces "Checking your session…" to screen readers. If the retry fails, the error and action return.
- A signed-out result clears company data. At `/invitation`, it opens the active invitation signed out; `/reset-password` and `/verify-email` keep their public recovery pages; elsewhere it opens sign-in. If an accepted identity is at `/invitation`, the signed-in invitation gate takes precedence. Password reset remains reachable through access and setup gates. Email confirmation is reachable while signed out, through the email-confirmation gate, or when the app router is open; other limited gates and first-company setup take precedence. Otherwise the accepted identity continues to the applicable access or setup screen or opens the app.
- A session expires after 14 days without use or 90 days after sign-in, even if used continuously. After expiry, verification returns the browser to the appropriate signed-out entry: the active invitation, a public password-reset or email-confirmation page when there, or sign-in otherwise.
- Automatic rechecks that fail keep the previous accepted screen. A superseded result cannot change the current screen.
- The app checks `GET /api/v1/bootstrap` at startup and on manual retries. It also rechecks when the page becomes visible and on window focus, with or without an active company. With a company open, it additionally rechecks every five minutes while visible. Background polling and reconnect checks are disabled.

## User flow

```mermaid
flowchart TD
  error["Unable to verify your session"] --> retry["Try again"]
  retry --> checking["Loading screen (announces Checking your session)"]
  checking -->|Accepted, invitation route| inviteSignedIn["See invitation gate; sign out to accept"]
  checking -->|Accepted, recovery route allowed| recovery["Continue password reset or email confirmation"]
  checking -->|Accepted, other route| accepted["Continue to access screen, company setup or app"]
  checking -->|Signed out, invitation route| inviteSignedOut["See the active invitation page signed out"]
  checking -->|Signed out, password-reset route| reset["Continue password recovery"]
  checking -->|Signed out, email-confirmation route| verify["Continue email confirmation"]
  checking -->|Signed out, other route| signIn["Go to sign in"]
  checking -->|Unresolved| error
```

## Code flow

```mermaid
flowchart TD
  retry["AuthError Try again sets CHECKING and calls checkAuth in report-error mode"] --> query["Refetch AUTH_STATUS_QUERY_KEY"]
  auto["Boot, visibility return and window focus; five-minute interval only with an active company"] --> query
  query --> bootstrap["AuthProvider calls fetchBootstrapAuthStatus for GET /api/v1/bootstrap"]
  bootstrap -->|Transport failure| unresolved["Build unresolved result; no /auth/me fallback on this caller"]
  bootstrap -->|Malformed response| unresolved
  bootstrap -->|Active View as member| active["Use bootstrap masquerade state, then validate and adopt the target projection"]
  bootstrap -->|No active View as member| body["Adopt inactive status and parse the combined session and optional company directory"]
  body -->|Invalid session| signedOut["Bootstrap returns signed-out result"]
  body -->|Valid session| pass["Accepted identity and access/setup gates"]
  body -->|Invalid payload| unresolved
  active -->|Adopted| pass
  active -->|Unverifiable| unresolved
  bootstrap -->|Superseded| drop["Discard stale result"]
  pass --> publish["publishAuthCheck only publishes the current result"]
  unresolved --> publish
  signedOut --> publish
  publish -->|Accepted, invitation route| invitation["AuthProvider opens SignedInInvitationGate; it reads the latest proof before access or setup routing"]
  publish -->|Accepted, password reset| publicReset["Render public ResetPassword through any limited or setup gate"]
  publish -->|Accepted, email confirmation at verify-email gate| verifyGate["Render VerifyEmail through the confirmation gate"]
  publish -->|Accepted, email-confirmation route with no gate or setup| verifyRouter["Render VerifyEmail in the app router"]
  publish -->|Accepted, other limited gate or setup| gates["Open the applicable access or setup gate"]
  publish -->|Accepted, ordinary route| app["Open app router"]
  publish -->|Signed out| reset["Invalidate View as member, clear scoped queries and planning"]
  reset -->|Invitation route| invitationSignedOut["SignInGate renders InvitationRoute with the retained active token"]
  reset -->|Password-reset route| publicReset
  reset -->|Email-confirmation route| verifySignedOut["SignInGate renders VerifyEmail signed out"]
  reset -->|Other route| signIn["Show sign-in"]
  publish -->|Unresolved automatic recheck| keep["Keep previous snapshot"]
  publish -->|Unresolved boot or explicit retry| error["Show AuthError with Try again"]
  waiting["AuthProvider is checking or shows AuthError at /invitation"] --> pending["usePendingInvitationFragment strips and retains the latest invitation proof"]
  invitation -->|Replacement while signed-in gate is shown| link["useInvitationLink captures and strips newest fragment; remounts card"]
  link --> invitation
```

See [Signed-in requests](../REFERENCE.md#signed-in-requests) for the guards and transaction checks and [Account admission](../REFERENCE.md#account-admission) for gate decisions. The pending invitation hook captures the proof while verification is checking or has failed. Whichever invitation view opens after verification reads the retained proof.

**Code references:** [AuthProvider.tsx](../../../apps/frontend/src/auth/AuthProvider.tsx#L39) · [useAuthStatus](../../../apps/frontend/src/auth/AuthProvider.tsx#L126) · [Retry and route precedence](../../../apps/frontend/src/auth/AuthProvider.tsx#L346) · [fetchBootstrapAuthStatus](../../../apps/frontend/src/auth/fetchAuthStatus.ts#L105) · [Pending invitation fragment while checking](../../../apps/frontend/src/auth/useInvitationLink.ts#L20) · [InvitationRoute](../../../apps/frontend/src/router.tsx#L151) · [Password reset and email confirmation routes](../../../apps/backend/start/routes/auth.ts#L20) · [Bootstrap route](../../../apps/backend/start/routes/bootstrap.ts#L8) · [BootstrapController.show](../../../apps/backend/app/controllers/bootstrap_controller.ts#L16) · [BootstrapService.read](../../../apps/backend/app/services/auth/bootstrap_service.ts) · [Session lifetime](../../../apps/backend/config/session.ts#L13) · [Account Kit session registry](../../../apps/backend/config/account_kit.ts#L79) · [authResponse.ts](../../../apps/frontend/src/auth/authResponse.ts#L124) · [Session and invitation coverage](../../../apps/frontend/src/auth/AuthProvider.signedInInvitation.test.tsx#L1)
