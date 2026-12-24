# US-TEAM-18 — Find an outstanding invitation

As an Owner or Admin, I want to browse and search outstanding invitations so that I can find the right recipient before acting.

**Status:** Current
**Access:** Admitted company member with live invitations:manage authority, outside View as member.
**Entry:** Team & access → Invitations
**Documentation:** [Invite teammates](../../docs/admin/invite-teammates.md#send-an-invitation)
**Source:** [InviteMemberPanel.tsx](../../../apps/frontend/src/components/team/InviteMemberPanel.tsx) · [useInvitationList.ts](../../../apps/frontend/src/components/team/useInvitationList.ts)

## Acceptance criteria

- The list opens on page one. Each row shows the recipient’s email, offered role and expiry. Invitations are ordered by role, email, creation time and ID. **Previous** and **Next** browse pages of up to 25 entries.
- **Search outstanding invites** is blank initially and accepts up to 200 characters. A pause commits the trimmed case-insensitive email search and returns to page one. An empty result offers **Clear search**. A failed read offers **Try again**.
- A fresh list contains open invitations. A mounted row can expire before the next read, keeping its expired status visible without **Resend** or **Revoke**.

## User flow

```mermaid
flowchart TD
  open["Open Invitations"] --> list["Browse pages or search by email"]
  list -->|Matches| row["Find a recipient and inspect the role and expiry"]
  list -->|No invitations| empty["See the empty list"]
  list -->|No search matches| clear["Clear or change the search"]
  clear --> list
  list -->|Read failed| retry["Select Try again"]
  retry --> list
```
