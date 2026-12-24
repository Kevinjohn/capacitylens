# US-ACCOUNT-10 — Create my account without an invitation

As a person without an invitation, I want to create my own account from the sign-in screen so that I can confirm my address, choose a password and ask for access.

**Status:** Current
**Access:** Signed-out person on an installation where the operator turned on `CAPACITYLENS_ALLOW_OPEN_SIGN_UP`, mail delivery is configured, an identity exists and the company exists.
**Entry:** [Sign-in screen](../navigation/US-NAV-10-sign-in-screen.md) → Need an account? Create one
**Documentation:** [Create an account](../../docs/sign-in/index.md#create-an-account)
**Source:** [SignInScreen.tsx](../../../apps/frontend/src/auth/SignInScreen.tsx); [SignUpForm.tsx](../../../apps/frontend/src/auth/SignUpForm.tsx); [new_account_controller.ts](../../../apps/backend/app/controllers/new_account_controller.ts)
**Coverage:** [open_sign_up.spec.ts](../../../apps/backend/tests/functional/auth/open_sign_up.spec.ts); [SignInScreen.test.tsx](../../../apps/frontend/src/auth/SignInScreen.test.tsx)

## Acceptance criteria

| Field | Control     | Required/default/conditions                                                                                                                                                                                                                                                                        |
| ----- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name  | Text input  | Required, initially blank with initial focus. Up to 100 Unicode code points after NFC and whitespace normalization (collapse runs and trim); empty values and disallowed characters are rejected rather than repaired or truncated. Ordinary punctuation and currency/math symbols remain allowed. |
| Email | Email input | Required, initially blank. Trimmed and lowercased; a valid address is at most 254 UTF-8 bytes.                                                                                                                                                                                                     |

- **Need an account? Create one** appears only when the signed-out answer carries `allowOpenSignUp`, and never while the first identity is still to be set up. It switches the card to **Create account** without the password fields or **Forgot password?**. **Already have an account? Sign in** switches back.
- The form never asks for a password and never signs anyone in. **Create account** is disabled during the request and **Creating your account…** is shown. A blank, overlong or disallowed name and an invalid address are reported before sending. An address that already has an account, a closed sign-up, unavailable mail and other refusals appear inline and leave the form open.
- An accepted request shows **Check your email. We've sent a link to {email} to confirm your address and choose your password.** with **Back to sign in**. If the account was created but the email could not be sent, the panel says so and points the person to **Forgot password?** on the sign-in screen; a password reset also confirms the address.
- The emailed link opens [Confirm my email address](US-ACCOUNT-07-confirm-email.md), where the person chooses their password for the first time. They then sign in and [request admission](../team/US-TEAM-05-request-admission.md) if still required. Confirmation can claim an unexpired invitation already waiting for that address and apply its admission and membership effects.

## User flow

```mermaid
flowchart TD
  signin["Sign-in screen"] -->|Need an account? Create one| form["Enter Name and Email and select Create account"]
  form -->|Already have an account? Sign in| signin
  form -->|Blank name, invalid address or refusal| error["Read the inline error and correct the form"]
  error --> form
  form -->|Accepted| sent["Check your email, then Back to sign in"]
  form -->|Created but email not sent| forgot["Use Forgot password? on the sign-in screen"]
  sent --> confirm["Open the emailed link and choose a password"]
  confirm --> again["Sign in with the chosen password"]
  again -->|Approval still needed| admission["Ask for access and wait for an Owner or Admin"]
  again -->|Already approved and admitted| continue["Continue to the company or remaining setup step"]
```
