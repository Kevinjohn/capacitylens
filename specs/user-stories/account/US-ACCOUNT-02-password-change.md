# US-ACCOUNT-02 — Change my password

As a signed-in person, I want to change my password so that I can keep my account protected with a new credential.

**Status:** Current
**Access:** Signed-in person who can open Account. The control remains visible in View as member, where the server refuses the write.
**Entry:** Account → Change password
**Documentation:** [Account](../../docs/using/account.md)
**Source:** [SecuritySection.tsx](../../../apps/frontend/src/components/settings/SecuritySection.tsx); [useSecurityViewModel.ts](../../../apps/frontend/src/components/settings/useSecurityViewModel.ts); [en.json](../../../apps/frontend/messages/en.json)

## Acceptance criteria

| Field                | Control        | Required/default/conditions                                  |
| -------------------- | -------------- | ------------------------------------------------------------ |
| Current password     | Password input | Required and initially blank; maximum 256 UTF-16 code units. |
| New password         | Password input | Required and initially blank; 8–128 Unicode code points.     |
| Confirm new password | Password input | Required and initially blank; must match New password.       |

- **Change password** is disabled until all three fields are nonempty and while a request is pending. Local validation associates errors with the affected field. A new password the server screens out, because it is too common or contains the person's full email address, an email local part of at least four Unicode characters or the product name, is refused on **New password**; any other server refusal appears on **Current password**.

- **Cancel** clears the draft and suppresses feedback from a late reply to that dialog. If the reply is lost, the current dialog asks the person to check which password works.
- A confirmed change ends all sessions. The open dialog shows **Password changed. Sign in again with your new password.**, or the warning that some follow-up cleanup failed while the new password is active, with **Go to sign in**. Selecting it or dismissing the dialog reloads into sign-in. A dialog dismissed before the reply reloads into sign-in as soon as the change is confirmed.

## User flow

```mermaid
flowchart TD
  open["Account → Change password"] --> fields["Enter current password and matching new password"]
  fields --> submit["Change password"]
  submit --> success["Success: read the outcome, then Go to sign in or close the dialog"]
  success --> signin["Sign in again with the new password"]
  submit --> error["Validation or refusal: correct the indicated field and retry"]
  submit --> unknown["Outcome unclear: check which password works"]
  fields --> cancel["Cancel: close the dialog and clear its fields"]
```

## Code flow

```mermaid
flowchart TD
  form["AccountView opens SecuritySection PasswordDialog"] -->|Cancel| clear["Reset draft; an already dispatched request continues"]
  form -->|Submit| validate["usePasswordChange checks the current length, new password policy and matching confirmation"]
  validate -->|Invalid| error["Current dialog shows the field error"]
  validate -->|Valid| request["authApi.changePassword"]
  request --> guard["Auth route refuses own-account writes in View as member"]
  guard -->|Allowed| current["PasswordController.update validates the request and reads the signed-in account through auth.use(web).getUserOrFail()"]
  current -->|Verified| kit["AccountRequestService calls Account Kit to check the current password, set the new password and revoke all registered sign-ins"]
  current -->|Refused| refused["Show refusal on Current password if the dialog still owns the request"]
  guard -->|Refused| refused
  kit -->|Common or account-context password refusal| newRefusal["Show refusal on New password if the dialog still owns the request"]
  kit -->|Wrong current password or other refusal| refused
  kit -->|Changed or committed with a follow-up warning| terminate["PasswordController terminates the browser session through the raw web guard"]
  terminate --> response["Ordinary success or E_CREDENTIAL_UPDATE_COMMITTED"]
  response -->|Dialog still current| completed["CompletedDialog shows the outcome and Go to sign in"]
  response -->|Dialog dismissed while pending| reload["continueToSignIn navigates to the root to sign in with the new password"]
  completed -->|Go to sign in or dismiss| reload
  request -->|No response| unknown["Current dialog asks the person to check which password works"]
```

See [Signed-in requests](../REFERENCE.md#signed-in-requests) for the raw guard and account check. See [Check my signed-in identity](US-ACCOUNT-01-identity.md) for Account visibility.

**Code references:** [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx#L101) · [SecuritySection.tsx](../../../apps/frontend/src/components/settings/SecuritySection.tsx#L99) · [CompletedDialog](../../../apps/frontend/src/components/settings/SecuritySection.tsx#L64) · [useSecurityViewModel.ts](../../../apps/frontend/src/components/settings/useSecurityViewModel.ts#L45) · [password_controller.ts](../../../apps/backend/app/controllers/password_controller.ts#L14) · [AccountRequestService.changePassword](../../../apps/backend/app/services/account_kit/account_request_service.ts#L37) · [auth.ts](../../../apps/backend/start/routes/auth.ts#L43) · [password_sessions.spec.ts](../../../apps/backend/tests/functional/auth/password_sessions.spec.ts#L178)
