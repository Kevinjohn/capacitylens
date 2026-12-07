# US-TEAM-07 — Link a member to a Resource

As an Owner or Admin, I want to link a member to a person Resource so that their sign-in is connected to the right schedule row.

**Status:** Current
**Access:** Owner or Admin with company member-management access.
**Entry:** Team & access → Members → Link Resource for {member}
**Documentation:** [Link a person to a member](../../docs-src/using/resources.md#link-a-person-to-a-member)
**Source:** [MemberResourceLink.tsx](../../apps/frontend/src/components/team/MemberResourceLink.tsx); [useMemberResourceLinkRequest.ts](../../apps/frontend/src/components/team/useMemberResourceLinkRequest.ts)

## Acceptance criteria

| Field            | Control                                                | Required/default/conditions                                                                                                                                                                                                                        |
| ---------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Link to Resource | Select, accessible as **Choose Resource for {member}** | Optional. Defaults to the current person or **No Resource linked**. Shows active people unlinked to another member, including the current person when available. Appears for an active member with eligible choices and no retained inactive link. |

- The link icon (**Link Resource for {member}**) opens **Link to Resource**. Selecting a person sets or changes the link immediately. Selecting **No Resource linked** clears it. **Remove link to resource** also clears an existing link, including for a suspended member or a retained inactive link. A retained inactive link shows **{name} (inactive — unlink only)**.
- After dispatch, the controls stay disabled until the confirmed link response is applied to the shared team cache (when the team query is settled and healthy) or until a newer member-directory read is accepted (after a refusal, uncertainty, failure, or when a team read was already in flight or errored). **Retry** is available if a fallback read fails. Dismissing the dialog or collapsing the inactive group preserves the in-progress action.
- Success is announced only when the member's link matches the submitted choice. Refusal and uncertainty appear as errors which remain until the next change.

## User flow

```mermaid
flowchart TD
  open["Select Link Resource for the member"] --> edit["Read the current link in Link to Resource"]
  edit -->|Set eligible person| submit["Submit selected person"]
  edit -->|Remove link or select No Resource linked| clear["Submit unlink"]
  edit -->|Close| close["Dismiss dialog"]
  submit --> reconcile["Check the result and current link"]
  clear --> reconcile
  reconcile -->|Confirmed choice matches| done["Hear success and see the current link"]
  reconcile -->|Fallback read fails| retry["Select Retry; changes stay disabled"]
  retry --> reconcile
  reconcile -->|Refused or uncertain| error["Read the error and review the current link"]
```

## Code flow

```mermaid
flowchart TD
  dialog["MemberResourceDialog shows eligible choices and retained link controls"] --> set["teamAccessApi sends PUT with userId, resourceId and current link revision or null"]
  dialog -->|Clear existing link| remove["teamAccessApi sends DELETE with userId and existing link revision"]
  dialog -->|Clear when already unlinked| local["Resolve locally"]
  set --> put["MemberResourceLinkController checks current actor authority; set checks member and person, revision, retained link and occupancy"]
  remove --> del["MemberResourceLinkController checks current actor authority; clear requires existing member and exact link revision"]
  put -->|Eligible and unchanged| noop["Return current matching link"]
  put -->|Eligible and changed| commit["Write association change, revision and audit"]
  del -->|Exact revision found| commit
  put -->|Refused| error["Keep returned error"]
  del -->|Refused or stale| error
  set -->|Unknown| unknown["Keep uncertainty message"]
  remove -->|Unknown| unknown
  commit --> patch["useMemberResourceLinkRequest applies the confirmed link and revision to the shared team cache when healthy and idle, or requests a newer directory read otherwise"]
  noop --> patch
  local --> patch
  patch -->|Patched| unlock["Enable controls and use canonical link; announce success only for a confirmed match"]
  patch -->|Fallback read| reread["useMemberResourceLinkRequest requests newer directory read"]
  error --> reread
  unknown --> reread
  reread -->|Accepted| unlock
  reread -->|Failed| retry["Keep controls blocked and offer Retry"]
  retry --> reread
```

**Code references:** [MemberResourceLink.tsx](../../apps/frontend/src/components/team/MemberResourceLink.tsx#L31) · [Dialog actions](../../apps/frontend/src/components/team/MemberResourceLink.tsx#L154) · [useMemberResourceLinkRequest.ts](../../apps/frontend/src/components/team/useMemberResourceLinkRequest.ts#L116) · [useTeamDirectory.ts](../../apps/frontend/src/components/team/useTeamDirectory.ts#L132) · [member_resource_link_controller.ts](../../apps/backend/app/controllers/member_resource_link_controller.ts#L24) · [member_resource_link_service.ts](../../apps/backend/app/services/member_resources/member_resource_link_service.ts#L61) · [admission_resource_links.spec.ts](../../apps/backend/tests/functional/auth/admission_resource_links.spec.ts#L170)
