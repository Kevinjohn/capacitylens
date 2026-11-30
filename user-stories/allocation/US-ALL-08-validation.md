# US-ALL-08 — The dialog rejects bad input

As an Editor, I want invalid allocation fields to be identified so that I can correct the booking before it is saved.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`) → Work mode → New allocation or Edit allocation → Save, or Duplicate on an eligible edit

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [AllocationDialog.tsx](../../apps/frontend/src/components/scheduler/AllocationDialog.tsx)

## Acceptance criteria

| Field        | Control      | Required/default/conditions                                                                                                                                                                                                                                                                                          |
| ------------ | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Activity     | Select       | Required (“Choose (or add) an activity.”); for a bound placeholder, effective project must match its project                                                                                                                                                                                                         |
| Start Date   | Date input   | Required; create and duplicate require an effective working day and availability. Changed assignee requires availability and a working day unless overridden. Same-assignee edits skip the first-working-day and time-off/closure start checks. Changing dates or override can still fail server availability bounds |
| End          | Date input   | Hours mode and external resources: required; not before Start; span up to 36,500 calendar days                                                                                                                                                                                                                       |
| Hours / day  | Select       | Hours mode: supplied value must be more than 0 and at most 24. The picker offers presets, as in [US-ALL-01](US-ALL-01-create.md).                                                                                                                                                                                    |
| Days of work | Number input | Days mode: greater than 0; at most 24 hours per day over Days over                                                                                                                                                                                                                                                   |
| Days over    | Number input | Days and Blocks modes: positive whole number up to the supported maximum, which can decrease near the end of the supported date domain                                                                                                                                                                               |
| Repeat until | Date input   | When repeating: required; not before today or Start; at most six calendar months after Start within the supported date range; must allow at least one later occurrence                                                                                                                                               |

## User flow

```mermaid
flowchart TD
  Form["Enter allocation fields"] -->|Cancel| Closed["Discard the unsent draft"]
  Form -->|Save or Duplicate| Gate{"Current Save draft or Duplicate?"}
  Gate -->|stale Save| Reopen["Reopen the allocation"]
  Gate -->|current Save or Duplicate| Verify{"Field values and applicable placement valid?"}
  Verify -->|no| Field["Correct the marked field and try again"]
  Verify -->|yes, unchanged edit| Closed
  Verify -->|yes, send requested operation| Sent["Submit the booking change"]
  Sent -->|accepted| Done["See saved booking and any warning"]
  Sent -->|refused| Error["See the error and retain the draft"]
  Sent -->|unconfirmed| Unknown["Check whether the change saved"]
```

## Code flow

```mermaid
flowchart TD
  Save["createAllocationIntents: Save or Duplicate from editable form"] --> Gate{"Save on a stale edit draft?"}
  Gate -->|yes| Stale["Reopen changed draft"]
  Gate -->|current Save or Duplicate| Check["parseAllocationIntentDraft owns field, date span and assignment validation"]
  Check -->|invalid| Field["Correct field and retry"]
  Check --> Placement["isNewPlacementRejected classifies the operation"]
  Placement -->|create or duplicate| First["Require effective working day and available start"]
  Placement -->|changed assignee| Reassign["Require available start and working day unless overridden"]
  Placement -->|same assignee| Diff["Skip first-start checks; buildAllocationUpdate can return no diff"]
  First -->|blocked| Field
  Reassign -->|blocked| Field
  First -->|accepted| Commit["commit authorizes and checks revision before server validation and write"]
  Reassign -->|accepted| Diff
  Diff -->|unchanged| Closed["Close without request"]
  Diff -->|changed| Commit
  Commit -->|accepted receipt| Saved["Close and show any advisory"]
  Commit -->|refused| Error["Form error; stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Read canonical state and reset history"]
```

Later occurrences use the [repeat policy](US-ALL-09-repeat-creation.md). The server independently validates a draft that passed client checks. It checks availability bounds on a changed placement even if the assignee stays the same. See [resource availability dates](../resources/US-RES-11-availability-dates.md). An unsent draft can also be canceled.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [allocationSubmit.ts](../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L80)
- [allocationDraft.ts](../../apps/frontend/src/components/scheduler/allocationDraft.ts#L68)
- [allocationSubmit.ts](../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L218)
- [planningIntents.ts](../../apps/frontend/src/data/planning/planningIntents.ts#L186)
- [entity_write_service.ts](../../apps/backend/app/services/planning/entity_write_service.ts#L91)
- [domain.ts](../../apps/backend/app/services/planning/entity_validation/domain.ts#L206)
- [allocation_start_availability.spec.ts](../../apps/backend/tests/functional/planning/allocation_start_availability.spec.ts#L41)
