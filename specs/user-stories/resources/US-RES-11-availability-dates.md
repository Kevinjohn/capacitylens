# US-RES-11 — Set a person's availability dates

As an Editor, I want to set a person’s availability dates so that capacity is zero outside their available period.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource or person row → Edit → Start date / End date
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx) · [ResourceAvailabilityFields.tsx](../../../apps/frontend/src/components/resources/ResourceAvailabilityFields.tsx)

**Coverage:** [Past end date confirmation in the resource form](../../../apps/frontend/src/components/resources/ResourceForm.test.tsx) · [Past end date comparison](../../../apps/frontend/src/lib/pastEndDate.test.ts)

## Acceptance criteria

| Field      | Control    | Required/default/conditions                                                       |
| ---------- | ---------- | --------------------------------------------------------------------------------- |
| Start date | Date field | People only. Optional, inclusive, initially blank on create and prefilled on edit |
| End date   | Date field | People only. Optional, inclusive, initially blank on create and prefilled on edit |

- **Save** accepts a blank bound and rejects an End date before Start date. Clearing a saved date makes that side unbounded. Existing allocations keep their dates when the availability dates change. A new allocation, or one whose assignee, dates or **Ignore working days** setting changes, is refused when any scheduled day falls outside the availability dates. **Ignore working days** does not lift that limit.
- If you move **Start date** past a filled **End date**, **End date** moves to the same date. An equal or later End stays in place, and a blank End stays blank. Editing **End date** never changes **Start date**.
- When creating a person with an **End date** before the company's **Today**, or changing an existing End date to a date before Today, Save asks **End date in the past** and **The end date is in the past. Was that intentional?** **Yes** continues the save; **No** closes the confirmation and keeps the form and draft open. Editing another field while leaving an already-past End date unchanged does not ask again. Placeholders do not have availability dates or this confirmation.
- A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** on the affected field and keeps the form open.

## User flow

```mermaid
flowchart TD
  A["Resources screen"] --> B["Add resource or edit a person"] --> C["Set optional Start date and End date"] --> SAVE["Choose Save"]
  C -->|Move a person’s Start date past a filled End date| Align["Move the end to the new start"]
  Align --> C
  C -->|Cancel| Z["Close the form"]
  SAVE --> VALID{"Date and range valid?"}
  VALID -->|No| F["Form stays open with error"]
  VALID -->|Yes| D{"End date is before company Today and new or changed?"}
  D -->|Yes| PROMPT["Confirm End date in the past"]
  PROMPT -->|No| C
  PROMPT -->|Yes| SUBMIT["Continue saving"]
  D -->|No| SUBMIT
  SUBMIT -->|acknowledged| E["Capacity is zero outside inclusive range"]
  SUBMIT -->|Refused or unconfirmed| ERR["Open draft shows the error. Check planning status before retrying"]
  SUBMIT -->|Cancel while saving| Z
  SUBMIT -->|stale opening row| Reopen["Reopen on the latest row"]
  SUBMIT -->|unchanged edit| Z
  SUBMIT -->|create blocked| Hold["Keep the form open"]
```
