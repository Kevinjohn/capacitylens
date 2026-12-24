# US-TEAM-03 — Resend an invitation

As an Owner or Admin, I want to resend an outstanding invitation so that its recipient can receive a fresh link.

**Status:** Current
**Access:** Owner or Admin with current invitation-management authority.
**Entry:** Team & access → Invitations
**Documentation:** [Invite teammates](../../docs/admin/invite-teammates.md#send-an-invitation)
**Source:** [InviteMemberPanel.tsx](../../../apps/frontend/src/components/team/InviteMemberPanel.tsx)

## Acceptance criteria

- **Resend** replaces the link on an unexpired invitation if the address remains unregistered. When mail is configured, CapacityLens emails the new link; when mail is not configured, CapacityLens opens the copyable link dialog once with the replacement link and invalidates the old token. A row that expires while the list is open can still display its email, offered role and expired status, but offers no action. An invitation that has expired on the server is refused and the list is reread. For a new link after expiry, create a new invitation for the unregistered address; see [Invite a teammate](US-TEAM-02-invite-member.md). A confirmed resend refreshes the list, including when the server says the new link was saved but delivery or link capture failed. An uncertain resend outcome reconciles the directory and refreshes the list; explicit refusals show an error.

The dialog uses the same [copy, manual-copy and dismissal controls](US-TEAM-02-invite-member.md#acceptance-criteria) as a newly issued link.

## User flow

```mermaid
flowchart TD
    Open["Open Invitations"] -->|Unexpired row| Row["Select Resend"]
    Open -->|Expired row| Expired["See expired status and no available action"]
    Row --> Resend["Request a fresh link"]
    Resend -->|"Mail configured and emailed"| Notice["Read sent notice and see the refreshed list"]
    Resend -->|"Mail not configured"| Copy["Open one-time copyable link dialog and see the refreshed list"]
    Resend -->|"Saved but delivery or link capture failed"| Warning["Read warning and see the refreshed list"]
    Resend -->|"Refused"| Error["Read the action error"]
    Resend -->|"Outcome unclear"| Reconcile["Read warning and refresh directory and invitations"]
    Resend -->|"Invitation gone"| Reread["Read the action error and see the refreshed list"]
```
