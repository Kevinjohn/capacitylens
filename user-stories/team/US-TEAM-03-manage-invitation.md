# US-TEAM-03 — Resend or revoke an invitation

As an Owner or Admin, I want to resend or revoke an outstanding invitation so that I can keep unaccepted access offers current.

**Status:** Current
**Access:** Owner or Admin with current invitation-management authority.
**Entry:** Team & access → Outstanding invites
**Documentation:** [Invite teammates](../../docs-src/admin/invite-teammates.md#revoke-an-invitation)
**Source:** [InviteMemberPanel.tsx](../../apps/frontend/src/components/team/InviteMemberPanel.tsx)

## Acceptance criteria

- Each invitation shows its email, offered role and expiry date or expired status.
- **Resend** is available even for an expired row. It requires configured mail and replaces the previous link. A confirmed resend refreshes the list, including when the server says the new link was saved but delivery failed. A refusal or lost reply shows an error without an automatic reread.
- **Revoke** cancels an unexpired invitation and refreshes the list. If its outcome is unknown, the app reconciles the directory before another attempt.

## User flow

```mermaid
flowchart TD
    Open["Open Outstanding invites"] --> Row["Choose an invitation"]
    Row --> Action{"Choose an available action"}
    Action -->|"Resend"| Resend["Request a fresh link"]
    Resend -->|"Saved and emailed"| Notice["Read sent notice and see the refreshed list"]
    Resend -->|"Saved but delivery failed"| Warning["Read warning and see the refreshed list"]
    Resend -->|"Refused or uncertain"| Error["Read the action error"]
    Action -->|"Revoke, when unexpired"| Revoke["Revoke invitation"]
    Revoke -->|Confirmed| Removed["Invitation disappears on refresh"]
    Revoke -->|Outcome unclear| Reconcile["Wait for directory reconciliation"]
    Revoke -->|Refused| Error
```

## Code flow

```mermaid
flowchart TD
  row["InviteMemberPanel renders outstanding invitations"] -->|Resend, including expired row| resend["useMemberInvites calls InvitationDeliveriesController.store"]
  resend --> check["requireInvitationManager checks live invitations:manage and mail must be configured"]
  check -->|Refused| error["Show action error"]
  check -->|Allowed| replace["Account Kit resend uses registered authorization, replaces the token, then attempts delivery"]
  replace -->|Emailed| sent["Show resend notice"]
  replace -->|Saved with failed delivery| warned["Show saved-but-not-emailed warning"]
  sent --> list["Reload invitations"]
  warned --> list
  resend -->|Unknown or refused result| error
  row -->|Revoke, unexpired row| revoke["useMemberInvites calls InvitationsController.destroy"]
  revoke --> kit["Check current manager; Account Kit revoke uses registered authorization and cancels the invitation"]
  kit -->|Confirmed| list
  kit -->|Refused| error
  revoke -->|Unknown| reconcile["Reconcile directory before another attempt"]
```

See [Account admission](../REFERENCE.md#account-admission) for shared account package boundaries and [Invite a teammate](US-TEAM-02-invite-member.md#code-flow) for invitation creation.

**Code references:** [InviteMemberPanel.tsx](../../apps/frontend/src/components/team/InviteMemberPanel.tsx#L141) · [InviteMemberPanel.tsx](../../apps/frontend/src/components/team/InviteMemberPanel.tsx#L178) · [useMemberInvites.ts](../../apps/frontend/src/components/team/useMemberInvites.ts#L95) · [useMemberInvites.ts](../../apps/frontend/src/components/team/useMemberInvites.ts#L137) · [invitation_deliveries_controller.ts](../../apps/backend/app/controllers/invitation_deliveries_controller.ts#L18) · [invitations_controller.ts](../../apps/backend/app/controllers/invitations_controller.ts#L45) · [invitations.spec.ts](../../apps/backend/tests/functional/auth/invitations.spec.ts#L362)
