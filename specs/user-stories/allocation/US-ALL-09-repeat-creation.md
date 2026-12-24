# US-ALL-09 — Create repeating weekly or monthly allocations

As an Editor, I want to create linked repeating allocations so that a repeating work pattern can be planned in one step.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Schedule (`/`) → Work mode → New allocation → Repeat
**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)
**Source:** [AllocationScheduleFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx), [allocationDialogDraft.ts](../../../apps/frontend/src/components/scheduler/allocationDialogDraft.ts)

## Acceptance criteria

Dates outside the supported four-digit-year domain show **Enter a valid date with a four-digit year.** and keep the allocation editor open.

| Field        | Control    | Required/default/conditions                                                                                                                                                                                                                           |
| ------------ | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repeat       | Select     | Create only; defaults to Doesn’t repeat; Weekly, Every 2 weeks, Every 3 weeks, Every 4 weeks or Monthly                                                                                                                                               |
| Repeat until | Date input | Required when repeating; suggested as the end of the second calendar month after Start; from the later of Today and Start through at most six calendar months after Start, within the supported date range. Must allow at least one later occurrence. |

- With a resource, activity, effective working week and valid compatible draft/span, the form previews **Creates {count} linked allocations through {repeatUntil}. Last start: {lastStart}.**
- Save separately validates first placement. A returned advisory can report counts of written occurrences that exceed capacity, overlap time off or start on non-working days. Later occurrences may start on non-working days or overlap time off or closures, including at their start. Ordinary span and reference validation still applies.
- Save creates the previewed occurrences as one undoable action; each occurrence remains separately editable.

## User flow

```mermaid
flowchart TD
  Form["Open New allocation and choose a pattern and Repeat until"] -->|Cancel| Closed["Discard the unsent draft"]
  Form -->|valid compatible draft| Preview["Review count and last start"]
  Form -->|invalid values| Field["Correct the repeat fields"]
  Preview -->|Save| Placement{"First start eligible?"}
  Placement -->|no| Field
  Placement -->|yes| Write["Request all occurrences together"]
  Write -->|write blocked locally| Blocked["The form stays open without a save advisory"]
  Write -->|accepted| Saved["See the linked bookings and any advisory"]
  Write -->|refused| Error["Read the error; keep the draft"]
  Write -->|unconfirmed| Unknown["Check whether the series was created"]
  Saved -->|Required fallback read fails| Refresh["See read error until a successful refresh"]
```
