# US-TEAM-02 — Invite a teammate

As an Owner or Admin, I want to email a teammate an invitation with a role so that they can create their account and join the company.

**Status:** Current
**Access:** Owner or Admin with current invitation-management authority.
**Entry:** Team & access → Members → Invite someone
**Documentation:** [Invite teammates](../../docs/admin/invite-teammates.md)
**Source:** [InviteMemberPanel.tsx](../../../apps/frontend/src/components/team/InviteMemberPanel.tsx)

## Acceptance criteria

| Field | Control     | Required/default/conditions                                                                                                               |
| ----- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Role  | Select      | Required. Initially **Editor**. Options are **Admin**, **Editor** and **Viewer**. The selection persists while the section stays mounted. |
| Email | Email input | Required, initially blank. Valid nonempty address, maximum 254 UTF-8 bytes. The server trims and lowercases it.                           |

- The **Invite someone** button appears in both **Members** and **Invitations**. Select **Invitations** to review and search outstanding invitations. The invitation dialog explains delivery and approval.
- **Create invite** creates a single-use link that expires after seven days. When mail is configured, CapacityLens emails the link and keeps it out of the interface; if delivery fails after the invitation was saved, the page explains that it was saved but not emailed and it can be resent. When mail is not configured, CapacityLens returns the link once in a copyable dialog so the Owner or Admin can share it privately; closing the dialog clears it from memory and it cannot be read back later. If link capture fails after commit, a warning tells the Owner or Admin to use **Resend** to generate a new link.
- An existing account is refused. If the address already has a pending invitation, no new invitation is saved or emailed. The form points to **Resend** and refreshes the list. An unconfirmed creation shows a warning and reconciles the directory. Revoke any unexpected new invitation before creating another. A confirmed creation clears the email and closes the dialog, including when the invitation was saved and mail failed. **Cancel** closes the dialog and retains the draft while the section is mounted.

- Select **Copy link** to copy the read-only link. If the clipboard is unavailable, the dialog selects the link for manual copying. **Done** clears it. Dismissing an uncopied link through the dialog’s ordinary close control warns before discarding it.

## User flow

```mermaid
flowchart TD
    Open["Owner or Admin opens Team & access"] --> Invite["Select Invite someone"]
    Invite --> Details["Read the dialog description, choose role and enter email"]
    Details -->|"Cancel"| Back["Return to Team & access with draft retained"]
    Details --> Submit["Select Create invite"]
    Submit --> Mail{"How is the invitation delivered?"}
    Mail -->|"Address already registered"| registered["Read the existing-account refusal"]
    Mail -->|"Already pending"| pending["Read the notice and use Resend"]
    Mail -->|"Mail configured and email succeeds"| Sent["Invitation emailed notice appears"]
    Mail -->|"Mail configured and delivery fails after saving"| Saved["Saved but not emailed notice appears"]
    Mail -->|"Mail not configured"| Copy["Copyable single-use invitation link dialog opens once"]
    Copy -->|Copy link| Clipboard["Copy the link or use selected text if the clipboard fails"]
    Copy -->|Done| Discard["Clear the link from the dialog"]
    Clipboard --> Discard
    Submit -->|Outcome unclear| Uncertain["Read the warning, wait for the directory, then revoke any unexpected new invitation before trying again"]
    Saved --> Later["Resend the invitation later"]
```
