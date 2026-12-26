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
- The password is checked through a single-use `delete-account` password confirmation, with the same wrong-password limit as ownership transfer, JSON import and company anonymisation. A wrong password shows **Incorrect password.** against the field and deletes nothing. The proof is spent before the separate deletion transaction. An Owner refusal appears at form level and requires a fresh confirmation on a later attempt.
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
