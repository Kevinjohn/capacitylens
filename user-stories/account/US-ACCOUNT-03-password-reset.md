# US-ACCOUNT-03 — Recover a forgotten password

As a person with an account, I want to reset a forgotten password so that I can sign in again.

**Status:** Current
**Access:** Public reset request when mail is configured. Reset requires a valid bearer.
**Entry:** [Sign-in screen](../navigation/US-NAV-10-sign-in-screen.md) → Forgot password?; emailed reset link
**Documentation:** [Account](../../docs-src/using/account.md)
**Source:** [ForgotPassword.tsx](../../apps/frontend/src/auth/ForgotPassword.tsx); [ResetPassword.tsx](../../apps/frontend/src/auth/ResetPassword.tsx); [en.json](../../apps/frontend/messages/en.json)

## Acceptance criteria

| Field | Control     | Required/default/conditions                                                                   |
| ----- | ----------- | --------------------------------------------------------------------------------------------- |
| Email | Email input | Required and initially blank. Trim and lowercase; a valid address is at most 254 UTF-8 bytes. |

- **Email reset link** requests a link. An accepted request says **If an account uses that address, we've emailed a reset link.** even when the address has no account or delivery fails. Syntax, unavailable mail, throttling and transport failure show an error and allow retry.

| Field            | Control        | Required/default/conditions                               |
| ---------------- | -------------- | --------------------------------------------------------- |
| New password     | Password input | Required and initially blank; 15–128 Unicode code points. |
| Confirm password | Password input | Required and initially blank; must match New password.    |

- **Set new password** uses the emailed link. A successful reset asks the person to sign in with the new password; invalid or expired links leave the form open with an inline link error. A new password that is too common, or contains the person's full email address, an email local part of at least four Unicode characters or the product name, leaves the form open with a message naming the reason. A lost or unconfirmed reply closes the form and asks the person to try the new password before requesting another link.

## User flow

```mermaid
flowchart TD
  open["Sign-in screen → Forgot password?"] --> email["Enter email → Email reset link"]
  email -->|Accepted| confirmation["See neutral confirmation"]
  email -->|Invalid or failed| requestError["Read the error and retry"]
  requestError --> email
  confirmation --> link["Open emailed link → Enter matching new passwords"]
  link --> set["Set new password"]
  set --> done["Success: go to sign in"]
  set --> invalid["Read the invalid or expired link error on the same form"]
  set --> unknown["Outcome unclear: try the new password before asking for another link"]
```

## Code flow

```mermaid
flowchart TD
  signIn["SignInScreen offers Forgot password? when reset email is available"] --> request["ForgotPassword validates and submits through authApi.requestPasswordReset"]
  request --> issue["PasswordResetRequestsController.store validates email and checks mail configuration before delegating to Account Kit"]
  issue -->|Accepted, including logged delivery failure| neutral["Show neutral acknowledgement"]
  issue -->|Refused or unavailable| deliveryError["Show request error"]
  request -->|No response| deliveryError
  link["Emailed reset URL opens the empty ResetPassword form"] -->|Valid submit| apply["authApi.resetPassword sends token and new password"]
  link -->|Invalid draft| field["Show field or link error"]
  apply --> kit["PasswordResetsController.update validates token and newPassword, then calls AccountRequestService to reset through Account Kit and end all sessions"]
  kit -->|Success| done["Show completion"]
  kit -->|Invalid token or other ordinary refusal| field
  kit -->|408 or 5xx, including committed warning| unknown["Ask the person to try the new password before seeking another link"]
  apply -->|No response| unknown
```

The browser submits directly. A separate API client can call the non-consuming `PasswordResetsController.show` preview. See [Password-reset availability](../settings/US-SET-13-password-reset-links.md) for the sign-in affordance.

**Code references:** [SignInScreen.tsx](../../apps/frontend/src/auth/SignInScreen.tsx#L83) · [ForgotPassword.tsx](../../apps/frontend/src/auth/ForgotPassword.tsx#L18) · [password_reset_requests_controller.ts](../../apps/backend/app/controllers/password_reset_requests_controller.ts#L16) · [ResetPassword.tsx](../../apps/frontend/src/auth/ResetPassword.tsx#L164) · [password_resets_controller.ts](../../apps/backend/app/controllers/password_resets_controller.ts#L12) · [AccountRequestService.resetPassword](../../apps/backend/app/services/account_kit/account_request_service.ts#L40) · [recovery.spec.ts](../../apps/backend/tests/functional/auth/recovery.spec.ts#L109)
