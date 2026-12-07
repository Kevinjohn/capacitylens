# US-TEAM-03 — Resend an invitation

As an Owner or Admin, I want to resend an outstanding invitation so that its recipient can receive a fresh link.

**Status:** Current
**Access:** Owner or Admin with current invitation-management authority.
**Entry:** Team & access → Outstanding invites
**Documentation:** [Invite teammates](../../docs-src/admin/invite-teammates.md#outstanding-invites)
**Source:** [InviteMemberPanel.tsx](../../apps/frontend/src/components/team/InviteMemberPanel.tsx)

## Acceptance criteria

- **Resend** replaces the link on an unexpired invitation if the address remains unregistered. It requires configured mail. A row that expires while the list is open can still display its email, offered role and expired status, but offers no action. An invitation that has expired on the server is refused and the list is reread. For a new link after expiry, create a new invitation for the unregistered address; see [Invite a teammate](US-TEAM-02-invite-member.md). A confirmed resend refreshes the list, including when the server says the new link was saved but delivery failed. Other refusals and a lost reply show an error without an automatic reread.

## User flow

```mermaid
flowchart TD
    Open["Open Outstanding invites"] -->|Unexpired row| Row["Select Resend"]
    Open -->|Expired row| Expired["See expired status and no available action"]
    Row --> Resend["Request a fresh link"]
    Resend -->|"Saved and emailed"| Notice["Read sent notice and see the refreshed list"]
    Resend -->|"Saved but delivery failed"| Warning["Read warning and see the refreshed list"]
    Resend -->|"Refused or uncertain"| Error["Read the action error"]
    Resend -->|"Invitation gone"| Reread["Read the action error and see the refreshed list"]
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
```

See [Account admission](../REFERENCE.md#account-admission) for shared account package boundaries and [Invite a teammate](US-TEAM-02-invite-member.md#code-flow) for invitation creation.

**Code references:** [InviteMemberPanel.tsx](../../apps/frontend/src/components/team/InviteMemberPanel.tsx#L141) · [useMemberInvites.ts](../../apps/frontend/src/components/team/useMemberInvites.ts#L141) · [invitation_deliveries_controller.ts](../../apps/backend/app/controllers/invitation_deliveries_controller.ts#L18) · [invitations.spec.ts](../../apps/backend/tests/functional/auth/invitations.spec.ts#L359)
