# US-ACCOUNT-02 — Change my password

As a signed-in person, I want to change my password so that I can keep my account protected with a new credential.

**Status:** Current
**Access:** Signed-in person who can open Account. The control remains visible in View as member, where the server refuses the write.
**Entry:** Account → Change password
**Documentation:** [Account](../../docs/using/account.md)
**Source:** [SecuritySection.tsx](../../../apps/frontend/src/components/settings/SecuritySection.tsx); [useSecurityViewModel.ts](../../../apps/frontend/src/components/settings/useSecurityViewModel.ts); [en.json](../../../packages/i18n/messages/en.json)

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
