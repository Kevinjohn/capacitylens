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

## Code flow

```mermaid
flowchart TD
  read["A fresh Account Kit list only returns unexpired rows"] --> row["InviteMemberPanel can keep a row mounted after expiry"]
  row -->|Resend, unexpired row| resend["useMemberInvites calls InvitationDeliveriesController.store"]
  resend --> check["requireInvitationManager checks live invitations:manage"]
  check -->|Refused| error["Show action error"]
  check -->|Allowed| replace["Account Kit resend checks authorization, refuses expired rows as not found, checks address is unregistered, replaces the token, then emails or captures the link in memory"]
  replace -->|Emailed| sent["Show resend notice"]
  replace -->|Captured without mail| copy["useMemberInvites scrubs mutation cache and opens one-time InviteLinkDialog"]
  copy --> share["Hand off to the copy and dismissal controls in Invite a teammate"]
  replace -->|Saved with failed delivery or missed capture| warned["Show warning"]
  sent --> list["Invalidate cached invitation pages and refresh the visible query"]
  copy --> list
  warned --> list
  resend -->|Refused result| error
  resend -->|Unknown outcome| reconcile["Show warning, reload invitations and reconcile directory"]
  replace -->|Not found, 404| gone["Show action error and reload invitations"]
```

See [Account admission](../REFERENCE.md#account-admission) for shared account package boundaries and [Invite a teammate](US-TEAM-02-invite-member.md#code-flow) for invitation creation.

**Code references:** [InviteMemberPanel.tsx](../../../apps/frontend/src/components/team/InviteMemberPanel.tsx#L316) · [useMemberInvites.ts](../../../apps/frontend/src/components/team/useMemberInvites.ts) · [invitation_deliveries_controller.ts](../../../apps/backend/app/controllers/invitation_deliveries_controller.ts#L18) · [invitations.spec.ts](../../../apps/backend/tests/functional/auth/invitations.spec.ts#L423)
