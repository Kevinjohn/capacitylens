# US-TEAM-07 — Link a member to a Resource

As an Owner or Admin, I want to link a member to a person Resource so that their sign-in is connected to the right schedule row.

**Status:** Current
**Access:** Owner or Admin with company member-management access.
**Entry:** Team & access → Members → Link Resource for {member}
**Documentation:** [Link a person to a member](../../docs/using/resources.md#link-a-person-to-a-member)
**Source:** [MemberResourceLink.tsx](../../../apps/frontend/src/components/team/MemberResourceLink.tsx); [useMemberResourceLinkRequest.ts](../../../apps/frontend/src/components/team/useMemberResourceLinkRequest.ts)

## Acceptance criteria

| Field            | Control                                                | Required/default/conditions                                                                                                                                                                                                                        |
| ---------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Link to Resource | Select, accessible as **Choose Resource for {member}** | Optional. Defaults to the current person or **No Resource linked**. Shows active people unlinked to another member, including the current person when available. Appears for an active member with eligible choices and no retained inactive link. |

- The link icon (**Link Resource for {member}**) opens **Link to Resource**. Selecting a person sets or changes the link immediately. Selecting **No Resource linked** clears it. **Remove link to resource** also clears an existing link, including for a suspended member or a retained inactive link. A retained inactive link shows **{name} (inactive — unlink only)**.
- After dispatch, controls stay disabled while the mutation and its directory read are pending. Closing the dialog preserves that pending state for the member. A successful mutation and read announce success. A failed read follows the directory’s retry path.
- A refusal or uncertain result rereads the directory, then shows the returned error or an uncertainty message for the member.

## User flow

```mermaid
flowchart TD
  open["Select Link Resource for the member"] --> edit["Read the current link in Link to Resource"]
  edit -->|Set eligible person| submit["Submit selected person"]
  edit -->|Remove link or select No Resource linked| clear["Submit unlink"]
  edit -->|Close| close["Dismiss dialog"]
  submit --> reconcile["Check the result and current link"]
  clear --> reconcile
  reconcile -->|Confirmed request and directory read| done["Hear success and see the current link"]
  reconcile -->|Directory read fails| retry["Select Retry in the directory"]
  retry --> reconcile
  reconcile -->|Refused or uncertain| error["Read the error and review the current link"]
```

## Code flow

```mermaid
flowchart TD
  dialog["MemberResourceDialog shows eligible choices and retained link controls"] --> set["useMemberResourceLinkRequests sends PUT with userId, resourceId and current link revision or null"]
  dialog -->|Clear existing link| remove["useMemberResourceLinkRequests sends DELETE with userId and existing link revision"]
  dialog -->|Clear when already unlinked| local["Resolve locally"]
  set --> put["MemberResourceLinkController checks current actor authority; set checks member and person, revision, retained link and occupancy"]
  remove --> del["MemberResourceLinkController checks current actor authority; clear requires existing member and exact link revision"]
  put -->|Eligible and unchanged| noop["Return current matching link"]
  put -->|Eligible and changed| commit["Write association change, revision and audit"]
  del -->|Exact revision found| commit
  put -->|Refused| error["Keep returned error"]
  del -->|Refused or stale| error
  set -->|Unknown| unknown["Classify uncertainty"]
  remove -->|Unknown| unknown
  commit --> reread["useMemberResourceLinkRequests awaits a directory reload"]
  noop --> reread
  local --> reread
  error --> rereadError["Reread before releasing pending and displaying action error"]
  unknown --> rereadError
  reread -->|Accepted| unlock["Release pending and announce success"]
  reread -->|Failed| retry["Release pending without success; directory exposes retry"]
  retry --> reread
```

**Code references:** [MemberResourceLink.tsx](../../../apps/frontend/src/components/team/MemberResourceLink.tsx#L31) · [Dialog actions](../../../apps/frontend/src/components/team/MemberResourceLink.tsx#L157) · [useMemberResourceLinkRequest.ts](../../../apps/frontend/src/components/team/useMemberResourceLinkRequest.ts) · [useTeamDirectory.ts](../../../apps/frontend/src/components/team/useTeamDirectory.ts#L211) · [member_resource_link_controller.ts](../../../apps/backend/app/controllers/member_resource_link_controller.ts#L24) · [member_resource_link_service.ts](../../../apps/backend/app/services/member_resources/member_resource_link_service.ts#L61) · [admission_resource_links.spec.ts](../../../apps/backend/tests/functional/auth/admission_resource_links.spec.ts#L182)
