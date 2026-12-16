# US-TEAM-11 — Record member sign-ins

As an Owner, I want to enable member sign-in recording so that I can see whether each member has signed in.

**Status:** Removed — the unrendered member sign-in tracking control, route and service were deleted.

**Access:** Historical journey for company Owners.

**Entry:** None.

**Documentation:** [Invite teammates](../../docs/admin/invite-teammates.md)

**Source:** [MembersSection.tsx](../../../apps/frontend/src/components/team/MembersSection.tsx)

## Acceptance criteria

- The unrendered toggle, **Signed in** column, server route and permission key were removed. The member table keeps its fixed five-column layout.

## User flow

Unavailable: the feature was removed.

```mermaid
flowchart TD
    A["Member sign-in tracking"] --> B["Unavailable"]
```

## Code flow

The member sign-in tracking route, service and client helpers were removed.

```mermaid
flowchart TD
  screen["MembersSection renders the five-column member table"] --> done["No sign-in tracking toggle or confirmation column"]
```

**Code references:** [MembersSection.tsx](../../../apps/frontend/src/components/team/MembersSection.tsx)
