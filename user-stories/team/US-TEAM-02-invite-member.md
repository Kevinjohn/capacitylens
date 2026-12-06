# US-TEAM-02 — Invite a teammate

As an Owner or Admin, I want to email a teammate an invitation with a role so that they can create their account and join the company.

**Status:** Current
**Access:** Owner or Admin with current invitation-management authority.
**Entry:** Team & access → Invite someone
**Documentation:** [Invite teammates](../../docs-src/admin/invite-teammates.md)
**Source:** [InviteMemberPanel.tsx](../../apps/frontend/src/components/team/InviteMemberPanel.tsx)

## Acceptance criteria

| Field | Control     | Required/default/conditions                                                                                                               |
| ----- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Role  | Select      | Required. Initially **Editor**. Options are **Admin**, **Editor** and **Viewer**. The selection persists while the section stays mounted. |
| Email | Email input | Required, initially blank. Valid nonempty address, maximum 254 UTF-8 bytes. The server trims and lowercases it.                           |

- The **Invite someone** section is its heading, the **Invite someone** button and any outstanding invitations; it has no intro paragraph. The explanation of email delivery and approval is the description of the invitation dialog.
- **Create invite** emails a link that expires after seven days. The ordinary invite sends the bearer by email. Missing mail configuration prevents creation. If delivery fails after the invitation was saved, the page explains that it was saved but not emailed and it can be resent.
- An existing account is refused. If the address already has a pending invitation, no new invitation is saved or emailed. The form points to **Resend** and refreshes the list. An unconfirmed creation shows a warning and reconciles the directory. Revoke any unexpected new invitation before creating another. A confirmed creation clears the email and closes the dialog, including when the invitation was saved and mail failed. **Cancel** closes the dialog and retains the draft while the section is mounted.

## User flow

```mermaid
flowchart TD
    Open["Owner or Admin opens Team & access"] --> Invite["Select Invite someone"]
    Invite --> Details["Read the dialog description, choose role and enter email"]
    Details -->|"Cancel"| Back["Return to Team & access with draft retained"]
    Details --> Submit["Select Create invite"]
    Submit --> Mail{"Can the invitation email be sent?"}
    Mail -->|"Mail is not configured"| Blocked["No invitation is created; read the mail setup message"]
    Mail -->|"Address already registered"| registered["Read the existing-account refusal"]
    Mail -->|"Already pending"| pending["Read the notice and use Resend"]
    Mail -->|"Email succeeds"| Sent["Invitation emailed notice appears"]
    Mail -->|"Delivery fails after saving"| Saved["Saved but not emailed notice appears"]
    Submit -->|Outcome unclear| Uncertain["Read the warning, wait for the directory, then revoke any unexpected new invitation before trying again"]
    Saved --> Later["Resend the invitation later"]
```

## Code flow

```mermaid
flowchart TD
  panel["InviteMemberPanel opens Invite someone dialog"] -->|Cancel| close["Close the dialog"]
  panel -->|Submit| validate["useMemberInvites trims and checks email syntax and length"]
  validate -->|Invalid| error["Show invite field error"]
  validate -->|Valid| request["teamAccessApi calls InvitationsController.store"]
  request --> auth["Validate and normalise request; requireInvitationManager checks live invitations:manage for the installation company"]
  auth -->|Allowed| mail{"Mail configured?"}
  auth -->|Refused| error
  mail -->|No| error
  mail -->|Yes| kit["Account Kit send uses the registered Access Control authorization callback, then saves before delivery"]
  kit -->|Existing account or other refusal| error
  kit -->|Address already has a pending invitation| pending["Say it is already invited and point to Resend"]
  pending --> reload
  kit -->|Saved and emailed| completed["Show emailed notice; clear the email and close the dialog"]
  kit -->|Saved but delivery failed| warning["HTTP 202: show warning; clear the email and close the dialog"]
  completed --> patch["Insert returned invitation into shared team cache when healthy and idle, else reload"]
  patch -->|Fallback| reload["Reload invitations"]
  warning --> reload
  request -->|Unknown outcome| reconcile["Show warning and reconcile directory before inviting again"]
```

**Code references:** [InviteMemberPanel.tsx](../../apps/frontend/src/components/team/InviteMemberPanel.tsx#L35) · [useMemberInvites.ts](../../apps/frontend/src/components/team/useMemberInvites.ts#L32) · [invitations_controller.ts](../../apps/backend/app/controllers/invitations_controller.ts#L22) · [invitation_answer_service.ts](../../apps/backend/app/services/admission/invitation_answer_service.ts#L37) · [package_callbacks_provider.ts](../../apps/backend/providers/package_callbacks_provider.ts#L63) · [account_kit.ts](../../apps/backend/config/account_kit.ts#L81) · [invitation.ts](../../apps/backend/app/validators/invitation.ts#L20) · [invitations.spec.ts](../../apps/backend/tests/functional/auth/invitations.spec.ts#L380)
