# US-TEAM-17 — Find a company member

As an Owner or Admin, I want to browse and search active and suspended memberships so that I can find the right person before managing access.

**Status:** Current
**Access:** Admitted company member with live members:manage authority, outside View as member.
**Entry:** Team & access → Members
**Documentation:** [Invite teammates](../../docs/admin/invite-teammates.md)
**Source:** [MembersSection.tsx](../../../apps/frontend/src/components/team/MembersSection.tsx) · [useMemberList.ts](../../../apps/frontend/src/components/team/useMemberList.ts)

## Acceptance criteria

- The active directory opens on page one. Switch to **Suspended members** when that list is available. The two lists have separate page and search state. Rows sort by role, then name, then user ID and show each member’s name, email, role, access status and resource link where applicable.
- **Search members** or **Search suspended members** starts blank, accepts up to 200 characters and matches name or email. Changing the search returns that list to page one. An empty search result offers **Clear search**.
- **Previous** and **Next** browse available pages of up to 25 memberships. If a change leaves the page past the end, the directory displays the last available page. A failed read offers a retry.

## User flow

```mermaid
flowchart TD
  open["Open Members"] --> status["Browse active or suspended memberships"]
  status --> search["Search by name or email, or page through results"]
  search -->|Matching rows| result["Find the member and available actions"]
  search -->|No matches| empty["Clear or change the search"]
  empty --> search
  search -->|Read failed| retry["Retry the read"]
  retry --> search
```
