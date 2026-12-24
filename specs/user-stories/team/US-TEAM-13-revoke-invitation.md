# US-TEAM-13 — Revoke an invitation

As an Owner or Admin, I want to revoke an outstanding invitation so that its unused access link stops working.

**Status:** Current
**Access:** Owner or Admin with current invitation-management authority.
**Entry:** Team & access → Invitations → Revoke
**Documentation:** [Invite teammates](../../docs/admin/invite-teammates.md#revoke-an-invitation)
**Source:** [InviteMemberPanel.tsx](../../../apps/frontend/src/components/team/InviteMemberPanel.tsx); [useMemberInvites.ts](../../../apps/frontend/src/components/team/useMemberInvites.ts)

## Acceptance criteria

- A fresh invitation list contains unexpired invitations. A row that expires while open can remain visible with its email, offered role and expired status, but has no action. Acceptance consumes the invitation.
- **Revoke** immediately cancels an unexpired invitation; it has no confirmation dialog. On success, **Invite revoked.** appears and the invitations list is read again, without the row. When that empties the page shown, the server returns the list's last page and the list follows it.
- A refusal shows the server error. If the reply is lost or the outcome cannot be classified, the app warns and reconciles the directory before another attempt. The revoked link can no longer be used. [Send a new invitation](US-TEAM-02-invite-member.md) if the address is still unregistered. For an existing account, use [admission approval](../settings/US-SET-19-company-admission.md). Revocation leaves independently existing memberships and admission grants intact.

## User flow

```mermaid
flowchart TD
  open["Open Invitations"] --> row["Choose Revoke on an unexpired invitation"]
  row -->|Confirmed| removed["See the invitation removed from the list"]
  row -->|Refused| error["Read the refusal"]
  row -->|Outcome unclear| reconcile["Read the warning and wait for directory reconciliation before retrying"]
  open -->|Expired row| expired["See expired status; no action is offered"]
```
