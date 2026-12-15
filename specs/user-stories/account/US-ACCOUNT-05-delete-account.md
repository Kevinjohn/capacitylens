# US-ACCOUNT-05 — Delete my account

As a signed-in person, I want to delete my account so that my sign-in and company memberships are removed.

**Status:** Current
**Access:** Signed-in person who can open Account. The control remains visible in View as member, where the server refuses the write. An Owner must transfer ownership before deletion.
**Entry:** Account → Delete account
**Documentation:** [Account](../../docs/using/account.md)
**Source:** [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx); [SecuritySection.tsx](../../../apps/frontend/src/components/settings/SecuritySection.tsx); [useSecurityViewModel.ts](../../../apps/frontend/src/components/settings/useSecurityViewModel.ts)

## Acceptance criteria

| Field            | Control        | Required/default/conditions                                                              |
| ---------------- | -------------- | ---------------------------------------------------------------------------------------- |
| Current password | Password input | Required and initially blank; maximum 256 UTF-16 code units. Confirms this one deletion. |

- Deletion permanently removes the sign-in, admission records, memberships and member-to-resource links. Planning resources and past schedules remain, and audit history retains the former user ID.
- **Delete account** is disabled with a blank password or during the request. **Cancel** clears the draft and suppresses late errors in that dialog. A confirmed deletion, including a committed warning, shows **Your account has been deleted.** with **Go to sign in**; selecting it or dismissing the dialog reloads into sign-in. A dialog dismissed before the reply reloads into sign-in as soon as the deletion is confirmed. A lost reply leaves the outcome unknown.
- The password is checked through a single-use `delete-account` password confirmation, with the same wrong-password limit as ownership transfer, import and company anonymisation. A wrong password shows **Incorrect password.** against the field and deletes nothing. The proof is spent before the separate deletion transaction. An Owner refusal appears at form level and requires a fresh confirmation on a later attempt.
- Once the caller's role resolves as Owner, **Delete account** shows **You own a company. Transfer ownership first, then delete your account.** with **Go to Team & access** (to `/team`, closing the dialog) and **Cancel**, and no password field or delete button. The server refusal stays the authority, for example while the role is still loading.

## User flow

```mermaid
flowchart TD
  open["Account → Delete account"] --> checks{"Current role resolved as Owner?"}
  checks -->|Yes| warning["Transfer ownership first"]
  warning -->|Go to Team & access| team["Open Team & access"]
  warning -->|Cancel| cancel
  checks -->|No| password["Enter current password"]
  password --> submit["Delete account"]
  submit --> denied["Wrong password: Incorrect password. shown on the field"]
  submit --> success["Success: Your account has been deleted. Go to sign in or close the dialog"]
  submit --> owner["Owner conflict: transfer ownership first"]
  submit --> unknown["Outcome unclear: check whether the account still works"]
  password --> cancel["Cancel: close the dialog and clear the field"]
```

## Code flow

```mermaid
flowchart TD
  dialog["AccountView opens SecuritySection DeleteAccountDialog"] --> role{"Resolved Owner?"}
  role -->|Yes| conflict["Render transfer-ownership warning with Go to Team & access and Cancel"]
  conflict -->|Go to Team & access| team["Navigate to the team page"]
  conflict -->|Cancel| clear
  role -->|No, cancel| clear["Clear the draft; a dispatched request continues"]
  role -->|No, submit| api["useAccountDeletion checks password length and calls authApi.deleteAccount"]
  api --> guard["Auth route refuses own-account writes in View as member"]
  guard -->|Allowed| current["AccountController.destroy validates the request and reads the current sign-in through the raw web guard"]
  current -->|Verified| proof["Issue and spend delete-account proof scoped to this user ID before the Kit deletion transaction"]
  current -->|Refused| field
  proof -->|Password or throttle refusal| field["Show the current-password error"]
  proof -->|Spent| kit["AccountController calls AccountRequestService to start Account Kit deletion and recheck the password inside its transaction"]
  kit -->|Owner| owner["E_ACCESS_CONTROL_LAST_OWNER: show transfer-ownership requirement"]
  kit -->|Wrong current password| field
  kit -->|Eligible| cleanup["Delete identity, admission records, memberships and links; record revision and audit; retain planning rows and clear the invitation inviter"]
  cleanup --> terminate["Terminate the browser session through the raw web guard"]
  terminate -->|Success or committed 503 E_ACCOUNT_DELETION_COMMITTED| outcome{"Dialog still current?"}
  outcome -->|Yes| completed["CompletedDialog confirms the deletion with Go to sign in"]
  outcome -->|Dismissed while pending| reload["continueToSignIn navigates to the root"]
  completed -->|Go to sign in or dismiss| reload
  api -->|No response| unknown["Show outcome unknown if the dialog is still current"]
  guard -->|Refused| field
```

See [Signed-in requests](../REFERENCE.md#signed-in-requests) for the raw guard and [the account package callbacks](../../../apps/backend/providers/package_callbacks_provider.ts#L63) for deletion effects. See [Check my signed-in identity](US-ACCOUNT-01-identity.md) for Account visibility.

**Code references:** [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx#L88) · [SecuritySection.tsx](../../../apps/frontend/src/components/settings/SecuritySection.tsx#L172) · [CompletedDialog](../../../apps/frontend/src/components/settings/SecuritySection.tsx#L64) · [useSecurityViewModel.ts](../../../apps/frontend/src/components/settings/useSecurityViewModel.ts#L128) · [account_controller.ts](../../../apps/backend/app/controllers/account_controller.ts#L23) · [AccountRequestService.deleteAccountData](../../../apps/backend/app/services/account_kit/account_request_service.ts#L45) · [auth.ts](../../../apps/backend/start/routes/auth.ts#L43) · [password_confirmation_service.ts](../../../apps/backend/app/services/auth/password_confirmation_service.ts#L53) · [package_callbacks_provider.ts](../../../apps/backend/providers/package_callbacks_provider.ts#L54) · [account_kit.ts](../../../apps/backend/config/account_kit.ts#L78) · [membership_effect_service.ts](../../../apps/backend/app/services/account_kit/membership_effect_service.ts#L29) · [account_deletion.spec.ts](../../../apps/backend/tests/functional/auth/account_deletion.spec.ts#L142)
