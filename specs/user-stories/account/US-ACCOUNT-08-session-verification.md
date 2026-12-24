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
