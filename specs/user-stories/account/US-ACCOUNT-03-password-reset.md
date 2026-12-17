# US-ACCOUNT-03 — Recover a forgotten password

As a person with an account, I want to reset a forgotten password so that I can sign in again.

**Status:** Current
**Access:** Public reset request when mail is configured. Reset requires a valid bearer. The reset page also opens for a signed-in person on a limited screen or company setup.
**Entry:** [Sign-in screen](../navigation/US-NAV-10-sign-in-screen.md) → Forgot password?; emailed reset link
**Documentation:** [Account](../../docs/using/account.md)
**Source:** [ForgotPassword.tsx](../../../apps/frontend/src/auth/ForgotPassword.tsx); [ResetPassword.tsx](../../../apps/frontend/src/auth/ResetPassword.tsx); [en.json](../../../apps/frontend/messages/en.json)

## Acceptance criteria

| Field | Control     | Required/default/conditions                                                                                                  |
| ----- | ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Email | Email input | Required and prefilled from the sign-in form when available. Trim and lowercase; a valid address is at most 254 UTF-8 bytes. |

- **Email reset link** requests a link. An accepted request says **If an account uses that address, we've emailed a reset link.** even when the address has no account or delivery fails. Invalid syntax, unavailable mail, throttling and failure to reach the server show an error and allow retry.
- **Forgot password?** replaces the sign-in form in place. The recovery address receives focus; **Back to sign in** returns to the sign-in form with the address retained.

| Field            | Control        | Required/default/conditions                              |
| ---------------- | -------------- | -------------------------------------------------------- |
| New password     | Password input | Required and initially blank; 8–128 Unicode code points. |
| Confirm password | Password input | Required and initially blank; must match New password.   |

- Opening the emailed link shows **Checking link…** while the server inspects it without spending it. A valid link shows the form. A used, expired or malformed link, or one without a token, shows the invalid-link message and **Go to sign in** with no password fields. If the check fails because the server or network is unavailable, **Could not check this reset link right now. Try again in a moment.** offers **Try again**.
- **Set new password** uses the emailed link. A successful reset ends existing sessions and asks the person to sign in with the new password. When it confirms an unconfirmed address, it also consumes any unexpired invitation already waiting there and applies its admission and membership effects. A link refused on submission leaves the form open with an inline link error. A new password that is too common, or contains the person's full email address, an email local part of at least four Unicode characters or the product name, leaves the form open with a message naming the reason. A lost or unconfirmed reply closes the form and asks the person to try the new password before requesting another link.

## User flow

```mermaid
flowchart TD
  open["Sign-in screen → Forgot password?"] --> email["Recovery form opens with the sign-in address focused"]
  email -->|Back to sign in| open
  email -->|Enter or edit email| request["Email reset link"]
  request -->|Accepted| confirmation["See neutral confirmation → Back to sign in"]
  request -->|Invalid or failed| requestError["Read the error and retry"]
  requestError --> email
  confirmation --> open2["Open emailed link: Checking link…"]
  open2 -->|Used, expired or malformed| spent["Read the invalid-link message → Go to sign in"]
  open2 -->|Could not check| retry["Try again"]
  retry --> open2
  open2 -->|Valid| link["Enter matching new passwords"]
  link --> set["Set new password"]
  set --> done["Success: go to sign in"]
  set --> invalid["Read the invalid or expired link error on the same form"]
  set --> unknown["Outcome unclear: try the new password before asking for another link"]
```

## Code flow

```mermaid
flowchart TD
  signIn["SignInScreen offers Forgot password? when reset email is available"] --> request["ForgotPassword validates and submits through authApi.requestPasswordReset"]
  request --> issue["POST /api/v1/auth/password-reset/requests reaches PasswordResetRequestsController.store; validate email, check mail configuration and delegate to Account Kit"]
  issue -->|Accepted, including logged delivery failure| neutral["Show neutral acknowledgement"]
  issue -->|Refused or unavailable| deliveryError["Show request error"]
  request -->|No response| deliveryError
  url["Emailed reset URL opens ResetPassword, also past a limited screen or company setup"] --> inspect["useResetLinkInspection calls POST /api/v1/auth/password-reset/preview; PasswordResetsController.show inspects without spending the link"]
  inspect -->|valid| link["Show the empty form"]
  inspect -->|Not valid, 400 or 422, or no token| invalid["LinkStatus shows the invalid link and Go to sign in"]
  inspect -->|Other failure or no response| unavailable["LinkStatus offers Try again, which inspects again"]
  unavailable --> inspect
  link -->|Valid submit| apply["authApi.resetPassword sends token and new password with PUT /api/v1/auth/password-reset"]
  link -->|Invalid draft| field["Show field or link error"]
  apply --> kit["PasswordResetsController.update validates token and newPassword, then calls AccountRequestService to reset through Account Kit and end existing sessions; first-time address confirmation can also claim its live invitations"]
  kit -->|Success| done["Show completion"]
  kit -->|Invalid token or other ordinary refusal| field
  kit -->|408 or 5xx, including committed warning| unknown["Ask the person to try the new password before seeking another link"]
  apply -->|No response| unknown
```

The inspection does not spend the link; only submission does. See [Password-reset availability](../settings/US-SET-13-password-reset-links.md) for the sign-in affordance.

**Code references:** [SignInScreen.tsx](../../../apps/frontend/src/auth/SignInScreen.tsx#L98) · [ForgotPassword.tsx](../../../apps/frontend/src/auth/ForgotPassword.tsx#L17) · [password_reset_requests_controller.ts](../../../apps/backend/app/controllers/password_reset_requests_controller.ts#L16) · [Reset preview and update routes](../../../apps/backend/start/routes/auth.ts#L20) · [useResetLinkInspection](../../../apps/frontend/src/auth/ResetPassword.tsx#L50) · [ResetPassword route token](../../../apps/frontend/src/auth/ResetPassword.tsx#L231) · [Reset route precedence](../../../apps/frontend/src/auth/AuthProvider.tsx#L376) · [password_resets_controller.ts](../../../apps/backend/app/controllers/password_resets_controller.ts#L12) · [AccountRequestService.resetPassword](../../../apps/backend/app/services/account_kit/account_request_service.ts#L71) · [Invitation effects callback](../../../apps/backend/providers/package_callbacks_provider.ts#L89) · [recovery.spec.ts](../../../apps/backend/tests/functional/auth/recovery.spec.ts#L109)
