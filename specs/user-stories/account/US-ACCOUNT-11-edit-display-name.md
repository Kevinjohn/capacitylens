# US-ACCOUNT-11 — Edit my display name

As a signed-in person, I want to edit my display name so that the name shown across CapacityLens is up to date.

**Status:** Current
**Access:** Signed-in person who can open Account, including with no active company when the company directory is unambiguous. The control remains visible in View as member, where the server refuses the write.
**Entry:** Account → **Edit name** → **Edit display name**
**Documentation:** [Account](../../docs/using/account.md#edit-your-display-name)
**Source:** [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx); [EditDisplayNameDialog.tsx](../../../apps/frontend/src/components/account/EditDisplayNameDialog.tsx); [AccountController](../../../apps/backend/app/controllers/account_controller.ts)
**Coverage:** [AccountView.test.tsx](../../../apps/frontend/src/components/account/AccountView.test.tsx); [account_update.spec.ts](../../../apps/backend/tests/functional/auth/account_update.spec.ts)

## Acceptance criteria

| Field        | Control                   | Required/default/conditions                                                                                                                                                                                                                                                     |
| ------------ | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Display name | Text input, initial focus | Required; prefilled with the current name. A background auth refresh replaces an untouched draft. Accepts up to 100 Unicode code points after NFC and whitespace normalisation (collapse runs and trim); refuses empty or disallowed characters and does not silently truncate. |

- **Save name** is disabled while the name is unchanged or invalid and while a request is pending. **Cancel** discards the draft and closes. Escape or an outside click on a dirty draft shows the unsaved-changes notice; dismissal is blocked while saving.
- A refusal or failed update request keeps the dialog open with an error so the person can correct or retry. After the server confirms the change, the auth cache is updated before refresh. If the bootstrap refresh fails, the previous session status is kept with the saved name, and the dialog still closes with an update notice. Save stays disabled when the loaded name is unchanged; if a submitted name matches the stored value after a concurrent change, the server returns `changed: false` and sends no email.
- If the dialog unmounts while a save is pending, the accepted result can still update the auth cache and refresh auth, but it does not call the dialog's close handler or show its update notice.
- After a changed name commits, CapacityLens attempts to email a notice to the account address when mail is configured. No configured address or a delivery failure does not undo the name change; delivery failure is logged without exposing the address.
- While viewing as another member, **Edit name** remains visible but the server refuses the account write.

## User flow

```mermaid
flowchart TD
  account["Open Account and choose Edit name"] --> prefill["Edit display name opens with the current name focused"]
  prefill --> edit["Change Display name"]
  edit -->|Cancel| close["Close without saving"]
  edit -->|Escape or outside click with edits| keep["Unsaved-changes notice keeps the dialog open"]
  keep --> edit
  edit -->|Unchanged| disabled["Save name stays disabled"]
  edit -->|Invalid value| invalid["Read the field error and correct the name"]
  invalid --> edit
  edit -->|Save name| submit{"Request outcome"}
  submit -->|Request refused or unclear| error["Read the error and retry"]
  error --> edit
  submit -->|Name already current after a concurrent update| current["See the current name and success notice; no email is sent"]
  submit -->|Changed and committed| committed["The new name is saved"]
  committed -->|Mail configured and address available| email["CapacityLens attempts the email notice after commit"]
  committed -->|No delivery configured| done["See the updated name and success notice"]
  email --> done
```

## Code flow

```mermaid
flowchart TD
  entry["AccountView opens EditDisplayNameDialog with auth.user.name"] --> dialog{"Edit the name or close the dialog?"}
  dialog -->|Unchanged| disabled["Save name remains disabled"]
  dialog -->|Invalid value| invalid["Show field error and keep the draft"]
  invalid --> dialog
  dialog -->|Explicit Cancel| close["Close without a request"]
  dialog -->|Escape or outside click while dirty| warning["FormDialog shows the unsaved-changes notice and stays open"]
  warning --> dialog
  dialog -->|Valid changed name, Save name| request["EditDisplayNameDialog calls PATCH /api/v1/auth/account with name"]
  request --> blocker["auth(web) and accountKitAccountBlocker reject account writes under View as member"]
  blocker -->|Refused| error["Keep dialog open and show the request error"]
  blocker -->|Allowed| validate["updateAccountValidator applies displayName and allowedFields"]
  validate -->|Invalid| error
  validate -->|Valid| current["AccountController reads the current web identity and calls AccountRequestService.updateDisplayName"]
  current --> transaction["Account Kit authentication.withCurrent rechecks the sign-in under the account lock; load User in its transaction"]
  transaction -->|Same canonical name| unchanged["Return changed false; do not save or send email"]
  transaction -->|Changed| save["Save User.displayName in the transaction, then commit"]
  transaction -->|Invalid session or transaction failure| error
  save --> notify{"Mail configured and account address available?"}
  notify -->|Yes| delivery["After commit, AccountNameNotificationService sends to the account address; delivery failure is logged and contained"]
  notify -->|No| response["Serialize name, changed and emailed"]
  delivery --> response
  unchanged --> response["Serialize name, changed and emailed"]
  response -->|Confirmed| cache["Patch auth status cache, invalidate team queries, then call AuthProvider.refreshAuth"]
  cache --> refresh["AuthProvider.refreshAuth checks auth and keeps the previous status if bootstrap refresh fails"]
  refresh --> mounted{"Is the dialog still mounted?"}
  mounted -->|Yes| success["Close dialog and show update notice"]
  mounted -->|No| departed["Skip the dialog close handler and update notice"]
  request -->|Request failure or no response| error
  error -->|Still open| retry["Keep the dialog available for correction or retry"]
```

The saved name remains committed if post-commit email delivery fails. A failed bootstrap refresh keeps the previous session status, including the updated name already published to the auth cache. If the dialog unmounts during the pending work, its mounted check skips the dialog close handler and update notice. See [Signed-in requests](../REFERENCE.md#signed-in-requests) for account routes and View as member boundaries.

**Code references:** [EditDisplayNameDialog.tsx](../../../apps/frontend/src/components/account/EditDisplayNameDialog.tsx#L32) · [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx#L136) · [AuthProvider.refreshAuth](../../../apps/frontend/src/auth/AuthProvider.tsx#L181) · [PATCH /auth/account route](../../../apps/backend/start/routes/auth.ts#L35) · [AccountController.update](../../../apps/backend/app/controllers/account_controller.ts#L21) · [updateAccountValidator](../../../apps/backend/app/validators/account.ts#L10) · [displayName](../../../apps/backend/app/validators/request_rules.ts#L65) · [AccountRequestService.updateDisplayName](../../../apps/backend/app/services/account_kit/account_request_service.ts#L49) · [AccountNameNotificationService](../../../apps/backend/app/services/account_kit/account_name_notification_service.ts#L19) · [account_update.spec.ts](../../../apps/backend/tests/functional/auth/account_update.spec.ts#L70) · [AccountView.test.tsx](../../../apps/frontend/src/components/account/AccountView.test.tsx#L131)
