# US-TEAM-03 — Resend or revoke an invitation

As an Owner or Admin, I want to resend or revoke an outstanding invitation so that I can keep unaccepted access offers current.

**Status:** Current
**Access:** Owner or Admin with current invitation-management authority.
**Entry:** Team & access → Outstanding invites
**Documentation:** [Invite teammates](../../docs-src/admin/invite-teammates.md#revoke-an-invitation)
**Source:** [InviteMemberPanel.tsx](../../apps/frontend/src/components/team/InviteMemberPanel.tsx)

## Acceptance criteria

- A fresh **Outstanding invites** list includes unexpired invitations. A row that expires while the list is open can still display its email, offered role and expired status, and offers no action. Acceptance consumes the invitation row.
- **Resend** replaces the link on an unexpired invitation if the address remains unregistered. It requires configured mail. An expired invitation cannot be resent: create a new invitation for the unregistered address, which replaces the expired row. If the link was accepted, the recipient signs in with the account they created and checks their access. A confirmed resend refreshes the list, including when the server says the new link was saved but delivery failed. A refusal shows an error; a refusal saying the invitation is gone (it expired on the server first) also rereads the list. A lost reply shows an error without an automatic reread.
- **Revoke** cancels an unexpired invitation and refreshes the list. If its outcome is unknown, the app reconciles the directory before another attempt.

## User flow

```mermaid
flowchart TD
    Open["Open Outstanding invites"] -->|Unexpired row| Row["Choose an invitation"]
    Open -->|Expired unused invitation, shown or absent| Create["Create an invitation for the unregistered address"]
    Open -->|Already accepted| Accepted["Recipient signs in and checks access"]
    Row --> Action{"Choose an available action"}
    Action -->|"Resend, when unexpired"| Resend["Request a fresh link"]
    Resend -->|"Saved and emailed"| Notice["Read sent notice and see the refreshed list"]
    Resend -->|"Saved but delivery failed"| Warning["Read warning and see the refreshed list"]
    Resend -->|"Refused or uncertain"| Error["Read the action error"]
    Resend -->|"Invitation gone"| Reread["Read the action error and see the refreshed list"]
    Action -->|"Revoke, when unexpired"| Revoke["Revoke invitation"]
    Revoke -->|Confirmed| Removed["Invitation disappears on refresh"]
    Revoke -->|Outcome unclear| Reconcile["Wait for directory reconciliation"]
    Revoke -->|Refused| Error
```

## Code flow

```mermaid
flowchart TD
  read["A fresh Account Kit list only returns unexpired rows"] --> row["InviteMemberPanel can keep a row mounted after expiry"]
  row -->|Resend, unexpired row| resend["useMemberInvites calls InvitationDeliveriesController.store"]
  resend --> check["requireInvitationManager checks live invitations:manage and mail must be configured"]
  check -->|Refused| error["Show action error"]
  check -->|Allowed| replace["Account Kit resend uses registered authorization, refuses an expired invitation as not found, checks the address is unregistered, replaces the token, then attempts delivery"]
  replace -->|Emailed| sent["Show resend notice"]
  replace -->|Saved with failed delivery| warned["Show saved-but-not-emailed warning"]
  sent --> patchResend["Update returned invitation in shared team cache when healthy and idle, else reload"]
  patchResend -->|Fallback| list["Reload invitations"]
  warned --> list
  resend -->|Unknown or refused result| error
  replace -->|Not found, 404| gone["Show action error and reload invitations"]
  row -->|Revoke, unexpired row| revoke["useMemberInvites calls InvitationsController.destroy"]
  revoke --> kit["Check current manager; Account Kit revoke uses registered authorization and cancels the invitation"]
  kit -->|Confirmed| patchRevoke["Remove invitation from shared team cache when healthy and idle, else reload"]
  patchRevoke -->|Fallback| list
  kit -->|Refused| error
  revoke -->|Unknown| reconcile["Reconcile directory before another attempt"]
```

See [Account admission](../REFERENCE.md#account-admission) for shared account package boundaries and [Invite a teammate](US-TEAM-02-invite-member.md#code-flow) for invitation creation.

**Code references:** [InviteMemberPanel.tsx](../../apps/frontend/src/components/team/InviteMemberPanel.tsx#L141) · [InviteMemberPanel.tsx](../../apps/frontend/src/components/team/InviteMemberPanel.tsx#L178) · [useMemberInvites.ts](../../apps/frontend/src/components/team/useMemberInvites.ts#L99) · [useMemberInvites.ts](../../apps/frontend/src/components/team/useMemberInvites.ts#L141) · [invitation_deliveries_controller.ts](../../apps/backend/app/controllers/invitation_deliveries_controller.ts#L18) · [invitations_controller.ts](../../apps/backend/app/controllers/invitations_controller.ts#L45) · [InvitationService.list](../../apps/backend/app/services/admission/invitation_service.ts#L27) · [invitations.spec.ts](../../apps/backend/tests/functional/auth/invitations.spec.ts#L359)
