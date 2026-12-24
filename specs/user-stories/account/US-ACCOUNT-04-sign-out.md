# US-ACCOUNT-04 — Sign out of this browser

As a signed-in person, I want to sign out of this browser so that this session ends when I am done.

**Status:** Current
**Access:** Any signed-in person.
**Entry:** Account, limited account access screen, Set up your company, company access recovery or a signed-in invitation → Sign out
**Documentation:** [Account](../../docs/using/account.md)
**Source:** [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx); [AccessScreens.tsx](../../../apps/frontend/src/auth/AccessScreens.tsx)

## Acceptance criteria

- Selecting **Sign out** ends the current browser session. Company records and other sign-ins are preserved. Other open tabs in this browser clear their planning data and check the session again. From a signed-in invitation, it reopens the currently active link while signed out, including a newer invitation opened while sign-out is pending. If a tokenless fragment replaces the link while sign-out is pending, reload opens the invitation page without a bearer; it never restores the older link. Other entries return to sign-in. If the request fails while the current screen still owns the action, it shows an inline error and offers a retry.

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
