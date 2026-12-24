# US-ALL-02 — Edit an existing allocation

As an Editor, I want to change an allocation in place so that an updated plan keeps its existing booking.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Schedule (`/`) → Work mode → select a work bar to open Edit allocation
**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)
**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx), [AllocationScheduleFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx)

## Acceptance criteria

| Field               | Control           | Required/default/conditions                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assignee            | Select            | Required. Prefilled with the current resource. Offers active resources of enabled kinds plus the current assignee even when their kind is hidden.                                                                                                                                                                                                                                                                                           |
| Project             | Select            | Prefilled with the saved project scope. Offers Internal, No specific project and active projects sorted by client and name. A bound placeholder fixes the Project. Changing Project or choosing a bound placeholder clears Activity.                                                                                                                                                                                                        |
| Activity            | Select            | Required. Prefilled with the saved activity. Internal offers Internal activities. No specific project offers All projects activities. A named project offers its Project-specific activities and All projects activities. Only All projects can save a separate named-project attribution. In a named project the picker groups All projects before Project-specific, then sorts by label. Duplicate names may show phase or other context. |
| Task                | Text input        | Optional; up to 100 characters; shown only when the company enables Show task field in schedule; prefilled                                                                                                                                                                                                                                                                                                                                  |
| Start               | Date input        | Required. Prefilled with the saved start date.                                                                                                                                                                                                                                                                                                                                                                                              |
| End                 | Date input        | Required in Hours mode and for external resources. Prefilled with the saved end date.                                                                                                                                                                                                                                                                                                                                                       |
| Hours / day         | Select            | Hours mode, not for external resources; prefilled; 1 h, 2 h - quarter day, 4 h - half day or 8 h - full day                                                                                                                                                                                                                                                                                                                                 |
| Days of work        | Number input      | Days mode, not for external resources; required; greater than 0; 0.5 step; prefilled                                                                                                                                                                                                                                                                                                                                                        |
| Days over           | Number input      | Days and Blocks modes, not for external resources; prefilled; whole number from 1 up to 36,500; lower maximum near the end of the supported date domain; disabled when the resource has no effective working days and Ignore working days is off                                                                                                                                                                                            |
| Status              | Segmented control | Prefilled with the saved status; Confirmed, Tentative or Completed                                                                                                                                                                                                                                                                                                                                                                          |
| Note                | Text input        | Optional, up to 1,000 characters. Prefilled with the saved note. Entering a replacement saves it. Clearing the field leaves the saved note unchanged.                                                                                                                                                                                                                                                                                       |
| Ignore working days | Checkbox          | Prefilled with the saved value; hidden for external resources                                                                                                                                                                                                                                                                                                                                                                               |

- In Hours mode or for an external resource, if you move **Start** past **End**, **End** moves to the same date. An equal or later **End** stays in place. Editing **End** never changes **Start**.
- Save checks the form’s opening company and row timestamp. A stale draft must be reopened. Edits keeping the same assignee skip the first-working-day and time-off/closure start checks. An unrelated Days or Blocks edit preserves the saved end when the inputs that determine the span stay the same. Changing dates or Ignore working days can still fail the server’s availability bounds check. Cancel discards an unsent draft.
- A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** in the form and keeps the editor open.

## User flow

```mermaid
flowchart TD
  Bar["Select a work bar in Work mode to open Edit allocation"] --> Form["Change the booking"]
  Form -->|Hours or external: move Start past End| Align["End moves to the new Start date"]
  Align --> Form
  Form -->|Hours or external: move End| Form
  Form -->|Days or Blocks| Counted["Set Days over; review the derived end-date hint"]
  Counted --> Form
  Form -->|Cancel| Closed["Discard the unsent draft"]
  Form -->|Save| Check{"Draft current and field values valid?"}
  Check -->|stale| Reopen["Reopen to edit current values"]
  Check -->|invalid| Field["Correct the marked field"]
  Check -->|no changes| Closed
  Check -->|changes| Wait["Proposed dates, assignee or hours can appear on the pending bar"]
  Wait -->|accepted| Saved["Close and show saved booking and any warning"]
  Wait -->|refused| Refused["Read the error and keep the draft"]
  Wait -->|unconfirmed| Unknown["Check whether the booking changed before trying again"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```
