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

## Code flow

```mermaid
flowchart TD
  screen["TeamAccessView makes MembersSection available with management access"] --> lists["useMemberList holds page and debounced search for each status"]
  lists --> read["memberListQueryOptions reads a company-scoped page"]
  read --> controller["MembersController.index validates filters and runs the actor transaction"]
  controller --> auth["MemberDirectoryService.listManaged checks live management authority"]
  auth -->|Refused| error["Report the member-list failure"]
  auth -->|Allowed| page["Filter by status and name or email, paginate, clamp overflow to the last page and build row projections"]
  page --> result["MemberTransformer returns entries with pagination metadata"]
  result --> show["useMemberList follows the served page; MembersSection displays the rows or empty result"]
  show -->|Search changes| lists
  read -->|Failed| error
  error -->|Retry| read
```

**Code references:** [TeamAccessView.tsx](../../../apps/frontend/src/components/team/TeamAccessView.tsx) · [MembersSection.tsx](../../../apps/frontend/src/components/team/MembersSection.tsx) · [useMemberList.ts](../../../apps/frontend/src/components/team/useMemberList.ts) · [useTeamDirectory.ts](../../../apps/frontend/src/components/team/useTeamDirectory.ts) · [MembersController.index](../../../apps/backend/app/controllers/members_controller.ts) · [MemberDirectoryService.listManaged](../../../apps/backend/app/services/membership/member_directory_service.ts)
