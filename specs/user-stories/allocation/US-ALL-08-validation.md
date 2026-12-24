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
