# US-ALL-05 — Add a new activity inline from the dialog

As an Editor, I want to add an activity from the allocation form so that I can assign new work without leaving the Schedule.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Schedule (`/`) → New allocation or Edit allocation → New activity name when inline creation is enabled
**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)
**Source:** [AllocationTargetFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationTargetFields.tsx), [AllocationScheduleFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx)

## Acceptance criteria

| Field             | Control    | Required/default/conditions                                                                                                                         |
| ----------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| New activity name | Text input | Required, at least 2 letters or digits, up to 100 characters after normalization. Available only when the company enables inline activity creation. |

- The name starts blank with a placeholder matching the selected Project scope. The inline activity setting is off by default. **Add activity** (or Enter in the field) creates an activity matching the selected Project: Internal creates an internal activity, No specific project an all-projects activity, and a project a project-specific activity. The new option is available in matching Project scopes. It is selected only if the user has made no change to Project, Assignee or Activity while the request was pending. An existing allocation draft can become stale if its own row changes while the activity is saving. Any newer inline name stays in the form. If saving the activity fails, the allocation form stays open and shows the error. The activity is saved separately from the allocation.

## User flow

```mermaid
flowchart TD
  Form["Open allocation form and choose a project scope"] --> Gate{"Inline activity creation enabled?"}
  Gate -->|no| Hidden["Inline fields are hidden"]
  Gate -->|yes| Submit["Enter a name and select Add activity or press Enter"]
  Submit -->|invalid or refused| Error["Read the error and correct the name or retry when ready"]
  Submit -->|blocked| Blocked["Keep the current form without selecting a new activity"]
  Submit -->|unconfirmed| Unknown["Check whether the activity was created"]
  Submit -->|accepted| Option["New option appears in matching Project scopes; select it only if Project, Assignee and Activity stayed the same"]
  Option -->|Cancel allocation| Keep["Separately saved activity remains"]
```
