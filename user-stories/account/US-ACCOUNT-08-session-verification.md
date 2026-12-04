# US-ACCOUNT-08 — Retry session verification

As a person whose session could not be checked, I want to retry verification so that I can continue when the service is available.

**Status:** Current
**Access:** Person whose session verification failed.
**Entry:** Session verification error → Try again
**Documentation:** [Sign-in and access](../../docs-src/sign-in/index.md)
**Source:** [AuthProvider.tsx](../../apps/frontend/src/auth/AuthProvider.tsx); [fetchAuthStatus.ts](../../apps/frontend/src/auth/fetchAuthStatus.ts)

## Acceptance criteria

- **Unable to verify your session** shows the failure message and offers **Try again**. Retrying shows the loading screen, which announces "Checking your session…" to screen readers. If the retry fails, the error and action return.
- A signed-out result clears company data from the browser and opens sign-in. An accepted identity continues to the appropriate access or setup screen or opens the app.
- A session expires after 14 days without use or 90 days after sign-in, even if used continuously. After expiry, verification returns the person to sign-in.
- Automatic rechecks that fail keep the previous accepted screen. A superseded result cannot change the current screen.
- The app checks `GET /api/v1/bootstrap` at startup and on manual retries. It also rechecks when the page becomes visible and on window focus, with or without an active company. With a company open, it additionally rechecks every five minutes while visible. Background polling and reconnect checks are disabled.

## User flow

```mermaid
flowchart TD
  error["Unable to verify your session"] --> retry["Try again"]
  retry --> checking["Loading screen (announces Checking your session)"]
  checking -->|Accepted| accepted["Continue to the appropriate access screen, company setup or app"]
  checking -->|Signed out| signIn["Go to sign in"]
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
  publish -->|Accepted| gates["Open access or setup gate, or app router"]
  publish -->|Signed out| reset["Invalidate View as member, clear scoped queries and planning, then show sign-in"]
  publish -->|Unresolved automatic recheck| keep["Keep previous snapshot"]
  publish -->|Unresolved boot or explicit retry| error["Show AuthError with Try again"]
```

See [Signed-in requests](../REFERENCE.md#signed-in-requests) for the guards and transaction checks and [Account admission](../REFERENCE.md#account-admission) for gate decisions.

**Code references:** [AuthProvider.tsx](../../apps/frontend/src/auth/AuthProvider.tsx#L39) · [useAuthStatus](../../apps/frontend/src/auth/AuthProvider.tsx#L77) · [Retry and routing](../../apps/frontend/src/auth/AuthProvider.tsx#L287) · [fetchBootstrapAuthStatus](../../apps/frontend/src/auth/fetchAuthStatus.ts#L105) · [Bootstrap route](../../apps/backend/start/routes/bootstrap.ts#L8) · [BootstrapController.show](../../apps/backend/app/controllers/bootstrap_controller.ts#L16) · [BootstrapService.read](../../apps/backend/app/services/auth/bootstrap_service.ts) · [Session lifetime](../../apps/backend/config/session.ts#L13) · [Account Kit session registry](../../apps/backend/config/account_kit.ts#L53) · [authResponse.ts](../../apps/frontend/src/auth/authResponse.ts#L124)
