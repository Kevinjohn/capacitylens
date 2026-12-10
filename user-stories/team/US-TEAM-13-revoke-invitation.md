# US-TEAM-13 — Revoke an invitation

As an Owner or Admin, I want to revoke an outstanding invitation so that its unused access link stops working.

**Status:** Current
**Access:** Owner or Admin with current invitation-management authority.
**Entry:** Team & access → Outstanding invites → Revoke
**Documentation:** [Invite teammates](../../docs-src/admin/invite-teammates.md#outstanding-invites)
**Source:** [InviteMemberPanel.tsx](../../apps/frontend/src/components/team/InviteMemberPanel.tsx); [useMemberInvites.ts](../../apps/frontend/src/components/team/useMemberInvites.ts)

## Acceptance criteria

- A fresh Outstanding invites list contains unexpired invitations. A row that expires while open can remain visible with its email, offered role and expired status, but has no action. Acceptance consumes the invitation.
- **Revoke** immediately cancels an unexpired invitation; it has no confirmation dialog. On success, **Invite revoked.** appears and the invitations list is read again, without the row. When that empties the page shown, the server returns the list's last page and the list follows it.
- A refusal shows the server error. If the reply is lost or the outcome cannot be classified, the app warns and reconciles the directory before another attempt. The revoked link can no longer be used. [Send a new invitation](US-TEAM-02-invite-member.md) if the address is still unregistered. For an existing account, use [admission approval](../settings/US-SET-19-company-admission.md). Revocation leaves independently existing memberships and admission grants intact.

## User flow

```mermaid
flowchart TD
  open["Open Outstanding invites"] --> row["Choose Revoke on an unexpired invitation"]
  row -->|Confirmed| removed["See the invitation removed from the list"]
  row -->|Refused| error["Read the refusal"]
  row -->|Outcome unclear| reconcile["Read the warning and wait for directory reconciliation before retrying"]
  open -->|Expired row| expired["See expired status; no action is offered"]
```

## Code flow

```mermaid
flowchart TD
  row["OutstandingInvites hides actions after local expiry"] -->|Revoke| mutation["useMemberInvites calls teamAccessApi.revokeInvitation"]
  mutation --> controller["InvitationsController.destroy validates company and invitation IDs and requires live invitation-management permission"]
  controller --> kit["Account Kit revokes the invitation under registered authorization"]
  kit -->|No content| patch["Invalidate cached invitation pages and refresh the visible query"]
  kit -->|Refused| error["Show the refusal"]
  mutation -->|Unknown or transport failure| recover["Warn, read the invitations list again and reconcile directory before another attempt"]
```

**Code references:** [OutstandingInvites](../../apps/frontend/src/components/team/InviteMemberPanel.tsx#L148) · [useMemberInvites.createRevokeInvite](../../apps/frontend/src/components/team/useMemberInvites.ts#L134) · [InvitationsController.destroy](../../apps/backend/app/controllers/invitations_controller.ts#L57) · [Account admission rules](../REFERENCE.md#account-admission) · [Invitation coverage](../../apps/backend/tests/functional/auth/invitations.spec.ts#L359)
