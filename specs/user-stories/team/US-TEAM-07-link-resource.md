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
