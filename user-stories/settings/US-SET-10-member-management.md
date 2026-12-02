# US-SET-10 — Open member management

As an Owner or Admin, I want to open the company member directory so that I can select the right member or invitation action.

**Status:** Current
**Access:** Owner and Admin with current member-management permission. Invitation controls require invitation-management permission.
**Entry:** Team & access → Members
**Documentation:** [Invite teammates](../../docs-src/admin/invite-teammates.md)
**Source:** [MembersSection.tsx](../../apps/frontend/src/components/team/MembersSection.tsx); [useTeamDirectory.ts](../../apps/frontend/src/components/team/useTeamDirectory.ts)

## Acceptance criteria

- Member controls appear after the scoped directory read succeeds. An initial 403 keeps the section hidden. A later 403 or another read failure replaces the list and actions with a directory error and **Retry**. Other failures can keep a previously accepted snapshot in the query cache while the error is displayed.
- **Invite someone** and **Outstanding invites** use the separate invitation permission and list. An invitation read failure can show an invitation error independently of the member list.
- [Waiting for approval](US-SET-19-company-admission.md) loads independently of the member and invitation lists.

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
  team -->|Allowed| directory["MembersSection mounts the scoped useTeamDirectory read"]
  team -->|Effective Owner or Admin outside View as member| approval["Waiting for approval mounts independently"]
  directory --> request["MembersController.index validates the company; withActor and MemberDirectoryService.readManaged check live members:manage"]
  request -->|403 without prior data| hidden
  directory -->|Pending| hidden
  request -->|Other failure or 403 after prior success| retry["Replace member and invitation controls with MembersErrorCard and Retry"]
  retry --> directory
  request -->|Accepted| rows["Render scoped directory and eligible row actions"]
  rows --> invites["Start independent listInvitations read after successful members read"]
  rows -->|Effective grant includes invitations:manage| panel["Render InviteMemberPanel"]
  invites -->|Read error| notice["Show invitation read error when applicable"]
  invites -->|Accepted| inviteRows["Supply rows when InviteMemberPanel is mounted"]
  inviteRows --> visible["Show Invite someone and any available invitation rows"]
  panel --> visible
```

Continue to [Invite a teammate](../team/US-TEAM-02-invite-member.md#code-flow), [Resend or revoke an invitation](../team/US-TEAM-03-manage-invitation.md#code-flow), [Change a member's role or access](../team/US-TEAM-06-change-membership.md#code-flow), [Link a member to a Resource](../team/US-TEAM-07-link-resource.md#code-flow) or [View the company as a member](../team/US-TEAM-08-view-as-member.md#code-flow).

**Code references:** [TeamAccessView.tsx](../../apps/frontend/src/components/team/TeamAccessView.tsx#L131) · [MembersSection.tsx](../../apps/frontend/src/components/team/MembersSection.tsx#L28) · [useTeamDirectory.ts](../../apps/frontend/src/components/team/useTeamDirectory.ts#L85) · [useDirectoryQueries](../../apps/frontend/src/components/team/useTeamDirectory.ts#L135) · [MembersController.index](../../apps/backend/app/controllers/members_controller.ts#L30) · [MemberDirectoryService.readManaged](../../apps/backend/app/services/membership/member_directory_service.ts#L73)
