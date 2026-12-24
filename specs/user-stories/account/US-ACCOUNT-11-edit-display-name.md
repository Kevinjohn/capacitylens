# US-ACCOUNT-11 — Edit my display name

As a signed-in person, I want to edit my display name so that the name shown across CapacityLens is up to date.

**Status:** Current
**Access:** Signed-in person who can open Account, including with no active company when the company directory is unambiguous. The control remains visible in View as member, where the server refuses the write.
**Entry:** Account → **Edit name** → **Edit display name**
**Documentation:** [Account](../../docs/using/account.md#edit-your-display-name)
**Source:** [AccountView.tsx](../../../apps/frontend/src/components/account/AccountView.tsx); [EditDisplayNameDialog.tsx](../../../apps/frontend/src/components/account/EditDisplayNameDialog.tsx); [AccountController](../../../apps/backend/app/controllers/account_controller.ts)
**Coverage:** [account_update.spec.ts](../../../apps/backend/tests/functional/auth/account_update.spec.ts)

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
