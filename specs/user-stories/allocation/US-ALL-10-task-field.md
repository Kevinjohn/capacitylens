# US-ALL-10 — Add an optional task to an allocation

As an Editor, I want to add a short task description so that an allocation can carry context without replacing its activity.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Schedule (`/`) → Work mode → New allocation or Edit allocation → Task when the company setting is on
**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)
**Source:** [AllocationScheduleFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx), [AllocationTargetFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationTargetFields.tsx)

## Acceptance criteria

| Field | Control    | Required/default/conditions                                                                                                                                                                                                                                                       |
| ----- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task  | Text input | Optional single-line field up to 100 characters after normalization. Blank on create, current value prefilled on edit. Clearing and saving removes Task. It is shown only when the company enables Show task field in schedule. Hidden task text is kept when the setting is off. |

The work list also shows a saved Task when this setting is on. See [Open a read-only person schedule](../scheduler/US-SCH-20-person-schedule-drawer.md).

## User flow

```mermaid
flowchart TD
  Form["Open the allocation form"] --> Flag{"Show task field in schedule enabled?"}
  Flag -->|no| Hidden["Task is hidden and an existing value is kept"]
  Flag -->|yes| Field["Enter or clear Task"]
  Field -->|Cancel| Closed["Discard unsent changes"]
  Field -->|Save with invalid value| Error["Correct Task"]
  Field -->|Save with valid value| Result["Use the allocation Save flow"]
  Result -->|saved| Popover["Read Task in the popover or hear it in the bar's accessible name"]
```
