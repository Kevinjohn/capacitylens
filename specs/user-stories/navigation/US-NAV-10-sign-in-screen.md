# US-NAV-10 — Sign in with a password

As a person with an existing password, I want to sign in so that I can reach the next access step or my company.

**Status:** Current

**Access:** Signed-out people with existing credentials. Confirmation, admission, membership and setup govern the next screen.

**Entry:** Sign-in screen after a signed-out session result

**Documentation:** [Account](../../docs/using/account.md)

**Source:** [SignInScreen.tsx](../../../apps/frontend/src/auth/SignInScreen.tsx)

## Acceptance criteria

| Field    | Control        | Required/default/conditions                                                                                                                                                                            |
| -------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Email    | Email input    | Initially blank with email autofill and initial focus when enabled. Required valid normalized address up to 254 UTF-8 bytes                                                                            |
| Password | Password input | Initially blank with current-password autofill. Required. The browser rejects submission above 256 UTF-16 code units and shows feedback. The server verifies the password against the sign-in identity |

- The sign-in wall opens ordinary addresses when signed out. The three [fixed emailed-link paths](../REFERENCE.md#emailed-account-links) can open their own screens instead, including when a link is missing its proof. Old token-in-path reset or confirmation links go to sign-in.
- Screens shown before a company exists (sign-in, registration, address confirmation, password reset, invitation acceptance and company setup) render in the installation default language returned by `/api/v1/bootstrap` (`CAPACITYLENS_DEFAULT_LANGUAGE`, defaulting to `en`). Pre-company emails remain English until translated email templates exist.
- Before the first identity exists, the sign-in card offers setup-link guidance in place of its credential and password-recovery controls.
- **Sign in** is disabled while busy. Validation, sign-in refusal, rate limit and server or network failures can leave an error on the form and allow another attempt.
- The screen has a clear heading, one form surface and a full-width primary **Sign in** action. Setup and service notices remain ahead of the form when present.
- Successful credential submission reloads the page for a new session check. An unconfirmed email address, missing admission or membership, or required first-company setup opens the corresponding step before company content.
- A session ends after 14 days without use or 90 days after sign-in. Signing in still accepts an existing password; the common-password and account-context screening applies when setting a new one.
- When the signed-out answer offers open sign-up, **Need an account? Create one** switches the card to [Create my account without an invitation](../account/US-ACCOUNT-10-open-sign-up.md). It never appears before the first identity exists.
- Password recovery is available when the sign-in state enables it. See [Reset a forgotten password](../account/US-ACCOUNT-03-password-reset.md) and [Sign out](../account/US-ACCOUNT-04-sign-out.md) for their own actions.

## User flow

```mermaid
flowchart TD
  ENTRY{"Open a fixed invitation, reset or confirmation address?"} -->|Yes| LINK["Open the applicable emailed-link screen"]
  ENTRY -->|No| OPEN{"Is there an existing sign-in identity?"} -->|Setup link needed| NOTICE["Read the setup-link guidance"]
  OPEN -->|Sign in available| ENTER["Enter Email and Password on the sign-in screen"]
  ENTER --> SUBMIT["Select Sign in"]
  ENTER -->|Need an account? Create one, when offered| CREATE["Create an account without an invitation"]
  SUBMIT -->|Invalid input, credential refusal, rate limit or request failure| ERROR["Read the form error and try again"]
  SUBMIT -->|Follow-up failed after session creation| POSTERROR["A form error can still appear after sign-in was registered"]
  ERROR --> ENTER
  SUBMIT -->|Accepted| RELOAD["Page reloads and checks session"]
  RELOAD -->|Could not check session| RETRY["Select Try again to check the session"]
  RETRY --> RELOAD
  RELOAD -->|No valid session| ENTER
  RELOAD -->|Email, admission or membership step pending| ACCESS["Follow the access screen"]
  RELOAD -->|Initial setup required| SETUP["Set up your company"]
  RELOAD -->|Company access allowed| APP["Continue to company entry"]
```
