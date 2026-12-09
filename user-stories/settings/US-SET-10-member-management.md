# US-SET-10 — Open member management

As an Owner or Admin, I want to open the company member directory so that I can select the right member or invitation action.

**Status:** Current
**Access:** Owner and Admin with current member-management permission. Invitation controls require invitation-management permission.
**Entry:** Team & access → Members
**Documentation:** [Invite teammates](../../docs-src/admin/invite-teammates.md)
**Source:** [MembersSection.tsx](../../apps/frontend/src/components/team/MembersSection.tsx); [useTeamDirectory.ts](../../apps/frontend/src/components/team/useTeamDirectory.ts)

## Acceptance criteria

- The member directory for **Team & access** arrives from the shared scoped team read when the caller holds both member-management and invitation-management permission. An initial 403 keeps the directory section hidden. A later 403 clears cached directory access and shows **Retry**; transient failures preserve a previously accepted snapshot alongside an error notice and **Retry**, clearing the error once a retry or sibling refresh succeeds.
- **Invite someone** reads from that shared scoped team query. **Outstanding invites** reads its own list, and [Waiting for approval](US-SET-19-company-admission.md) reads its own paged admission request lists, which a reload of the directory reads again.
- **Outstanding invites** appears only while there is an open invitation or its search holds text. It shows one server page of 25 invitations, ordered by role, then email address, then when each was sent, with the same page footer and announcements as the member lists. Its search (**Search outstanding invites**) matches email addresses on the server after typing pauses, ignoring case, and returns the list to its first page; a search with no match shows **No outstanding invites match** with **Clear search**. When a page or search cannot be read, the list says so with **Retry** and keeps the rows it last showed. After an invitation is created, resent or revoked, every page of the list is read again.
- **Members** lists active members and **Suspended members** lists suspended ones; **Suspended members** appears only while someone is suspended or its search holds text. Each list shows one server page of 25 members, ordered by role, then name, then user id. A list's page footer (**Showing 1–25 of 64**, **Previous**, compact page numbers and **Next**) appears only when it holds more than 25 members; the current page carries `aria-current="page"`, and boundary controls are disabled but keep keyboard focus. A page change or search result is announced to screen readers without moving focus.
- Each list has its own search (**Search members**, **Search suspended members**), which matches name or email address on the server after typing pauses, ignoring case, and returns that list alone to its first page. A search with no match shows **No members match** or **No suspended members match** with **Clear search**, distinct from the empty directory. When a page or search cannot be read, that list says so with **Retry** and keeps the rows it last showed; its search stays editable.
- When a change empties the page shown, such as suspending its only member, the server returns that list's last page and the directory follows it. Ownership transfer candidates and linked Resources come from the server for the whole company, whatever page or search is shown.

## User flow

```mermaid
flowchart TD
  team["Open Team & access"] --> directory{"Member directory available?"}
  directory -->|Awaiting access or initial 403| hidden["Member actions stay hidden"]
  directory -->|Other read failure or later 403| retry["Read the error and select Retry"]
  retry --> directory
  directory -->|Available| rows["Review Members and choose an eligible action"]
  rows -->|Member action| member["Change role or status, or manage a Resource link"]
  rows -->|Invitation action| invite["Invite someone, or select an available action on an outstanding invite"]
```

## Code flow

```mermaid
flowchart TD
  team["TeamAccessView resolves members:manage for current access"] -->|Unavailable| hidden["Keep member controls hidden"]
  team -->|Allowed| directory["MembersSection mounts the scoped Team read (useTeamDirectory) and one members list query per status (useMemberList), keyed by its page and search"]
  team -->|Effective Owner or Admin outside View as member| approval["Waiting for approval reads its own admission request lists (useAdmissionList)"]
  directory --> request["TeamController.show validates the company; withActor and TeamService.read check live members:manage and invitations:manage"]
  request -->|403 without prior data| hidden
  directory -->|Pending| hidden
  request -->|Other failure or 403 after prior success| retry["Show error alert and Retry over unavailable or retained snapshot"]
  retry --> directory
  directory --> lists["MembersController.index validates status, search and page; MemberDirectoryService.listManaged checks live members:manage and returns one page"]
  lists -->|Read failed| listRetry["Show the failure and Retry in that list, keeping its last rows"]
  listRetry --> directory
  request -->|Accepted| manage["MemberDirectoryService calls Access Control decideManagement for each row"]
  manage --> rows["Render the scoped snapshot and available actions using the projected management decisions"]
  rows -->|Effective grant includes invitations:manage| panel["Render InviteMemberPanel with one invitations list query (useInvitationList), keyed by its page and search; InvitationsController.index checks live invitations:manage and returns one page"]
  panel --> visible["Show Invite someone and any available invitation rows"]
```

Continue to [Invite a teammate](../team/US-TEAM-02-invite-member.md#code-flow), [Resend an invitation](../team/US-TEAM-03-manage-invitation.md#code-flow), [Revoke an invitation](../team/US-TEAM-13-revoke-invitation.md#code-flow), [Change a member's role](../team/US-TEAM-06-change-membership.md#code-flow), [Suspend a member](../team/US-TEAM-14-suspend-member.md#code-flow), [Restore a suspended member](../team/US-TEAM-15-restore-member.md#code-flow), [Link a member to a Resource](../team/US-TEAM-07-link-resource.md#code-flow) or [View the company as a member](../team/US-TEAM-08-view-as-member.md#code-flow).

**Code references:** [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx) · [MembersSection.tsx](../../apps/frontend/src/components/team/MembersSection.tsx) · [useTeamDirectory.ts](../../apps/frontend/src/components/team/useTeamDirectory.ts) · [useMemberList.ts](../../apps/frontend/src/components/team/useMemberList.ts) · [useInvitationList.ts](../../apps/frontend/src/components/team/useInvitationList.ts) · [team_controller.ts](../../apps/backend/app/controllers/team_controller.ts) · [members_controller.ts](../../apps/backend/app/controllers/members_controller.ts) · [team_service.ts](../../apps/backend/app/services/membership/team_service.ts) · [member_directory_service.ts](../../apps/backend/app/services/membership/member_directory_service.ts)
