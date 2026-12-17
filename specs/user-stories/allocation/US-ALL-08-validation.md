# US-ALL-08 — The dialog rejects bad input

As an Editor, I want invalid allocation fields to be identified so that I can correct the booking before it is saved.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`) → Work mode → New allocation or Edit allocation → Save, or Duplicate on an eligible edit

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx)

## Acceptance criteria

| Field        | Control      | Required/default/conditions                                                                                                                                                                                                                                                                                          |
| ------------ | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Activity     | Select       | Required (“Choose (or add) an activity.”); for a bound placeholder, effective project must match its project                                                                                                                                                                                                         |
| Start        | Date input   | Required; create and duplicate require an effective working day and availability. Changed assignee requires availability and a working day unless overridden. Same-assignee edits skip the first-working-day and time-off/closure start checks. Changing dates or override can still fail server availability bounds |
| End          | Date input   | Hours mode and external resources: required; not before Start; span up to 36,500 calendar days. In these modes, if Start moves past End, End moves to the same date. Days and Blocks use Days over and derive the end date                                                                                           |
| Hours / day  | Select       | Hours mode: supplied value must be more than 0 and at most 24. The picker offers presets, as in [US-ALL-01](US-ALL-01-create.md).                                                                                                                                                                                    |
| Days of work | Number input | Days mode: greater than 0; at most 24 hours per day over Days over                                                                                                                                                                                                                                                   |
| Days over    | Number input | Days and Blocks modes: positive whole number up to 36,500, which can decrease near the end of the supported date domain                                                                                                                                                                                              |
| Repeat until | Date input   | When repeating: required; not before today or Start; at most six calendar months after Start within the supported date range; must allow at least one later occurrence                                                                                                                                               |

## User flow

```mermaid
flowchart TD
  Form["Enter allocation fields"] -->|Cancel| Closed["Discard the unsent draft"]
  Form -->|Save or Duplicate| Gate{"Current Save draft or Duplicate?"}
  Gate -->|stale Save| Reopen["Reopen the allocation"]
  Gate -->|current Save or Duplicate| Verify{"Field values and applicable placement valid?"}
  Verify -->|no| Field["Read the form error, correct the draft and retry"]
  Verify -->|yes, unchanged edit| Closed
  Verify -->|yes, send requested operation| Sent["Submit the booking change"]
  Sent -->|accepted| Done["See saved booking and any warning"]
  Sent -->|refused| Error["See the error and retain the draft"]
  Sent -->|unconfirmed| Unknown["Check whether the change saved"]
```

## Code flow

```mermaid
flowchart TD
  Form["AllocationScheduleFields renders editable date controls"] -->|Hours or external: Start passes End| Sync["createDateRangeStartChange advances End to Start"]
  Form -->|Days or Blocks| COUNTED["CountedSpanFields uses Days over and a derived End hint"]
  Sync --> Form
  COUNTED --> Form
  Form -->|Save or Duplicate| Save["createAllocationIntents handles the requested operation"]
  Save --> Action{"Operation?"}
  Action -->|Save| Permission{"canEdit?"}
  Permission -->|no| Blocked["Keep draft open without dispatch"]
  Permission -->|yes| Gate{"Opening edit draft stale?"}
  Gate -->|yes| Stale["Reopen changed draft"]
  Gate -->|current edit or new draft| Check["parseAllocationIntentDraft owns field, date span and assignment validation"]
  Action -->|Duplicate existing allocation| Check
  Check -->|invalid| Field["Read the error and correct the draft"]
  Check --> Placement["isNewPlacementRejected classifies the operation"]
  Placement -->|create or duplicate| First["Require effective working day and available start"]
  Placement -->|changed assignee| Reassign["Require available start and working day unless overridden"]
  Placement -->|same assignee| Diff["Skip first-start checks; buildAllocationUpdate can return no diff"]
  First -->|blocked| Field
  Reassign -->|blocked| Field
  First -->|accepted| Send["Build create, repeat or duplicate intent"]
  Send -->|ready| Commit["The planning transaction checks live access; writeEntity checks the timestamp for edits and validates fields before persistence"]
  Send -->|create or duplicate blocked| Blocked
  Reassign -->|accepted| Diff
  Diff -->|unchanged, row missing or store read-only| Closed["Close without request"]
  Diff -->|changed| Commit
  Commit -->|accepted receipt| Saved["Close and show any advisory"]
  Commit -->|refused| Error["Form error; stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Read canonical state without replay"]
```

First-placement errors for Start and a fixed Assignee can appear in the form alert without a control association. See [field error association](../accessibility/US-KBD-05-field-error-association.md). Later occurrences use the [repeat policy](US-ALL-09-repeat-creation.md). The server independently validates a draft that passed client checks. It checks availability bounds on a changed placement even if the assignee stays the same. See [resource availability dates](../resources/US-RES-11-availability-dates.md). An unsent draft can also be canceled.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [parseAllocationIntentDraft](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L93)
- [DateRangeFields](../../../apps/frontend/src/components/scheduler/AllocationDialogFieldLayout.tsx#L44)
- [createDateRangeStartChange](../../../apps/frontend/src/components/common/fields/createDateRangeStartChange.ts)
- [allocationDraft.ts](../../../apps/frontend/src/components/scheduler/allocationDraft.ts#L68)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L224)
- [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L187)
- [entity_write_service.ts](../../../apps/backend/app/services/planning/entity_write_service.ts#L83)
- [domain.ts](../../../apps/backend/app/services/planning/entity_validation/domain.ts#L207)
- [allocation_start_availability.spec.ts](../../../apps/backend/tests/functional/planning/allocation_start_availability.spec.ts#L41)
