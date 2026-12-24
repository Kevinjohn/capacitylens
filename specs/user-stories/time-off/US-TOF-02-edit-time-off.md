# US-TOF-02 — Edit a time-off entry

As an Editor, I want to edit one time-off entry so that its dates and type stay current without changing other occurrences.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Time off → Personal time off → dated row Edit button
**Documentation:** [time-off.md](../../docs/using/time-off.md)
**Source:** [TimeOffForm.tsx](../../../apps/frontend/src/components/time-off/TimeOffForm.tsx), [TimeOffRepeatFields.tsx](../../../apps/frontend/src/components/time-off/TimeOffRepeatFields.tsx)

## Acceptance criteria

A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** and keeps the form open.

| Field    | Control    | Required/default/conditions                                                                                                                                                                    |
| -------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resource | Select     | Required. Prefilled with saved resource. Active people and enabled placeholders are available. A selected active placeholder is retained if its feature is off. External parties are excluded. |
| Start    | Date input | Required; prefilled with the saved start date                                                                                                                                                  |
| End      | Date input | Required; prefilled with the saved end date; cannot precede Start                                                                                                                              |
| Type     | Select     | Prefilled with the saved type; options Holiday, Sick, Unpaid or Other                                                                                                                          |
| Note     | Text input | Optional, up to 1,000 characters. Effective Owners and Admins receive the current value and can clear it. Editor saves preserve the stored note.                                               |

- **Save** and the editors are disabled while the request is pending. Footer **Cancel** remains enabled. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- If you move **Start** past **End**, **End** moves to the same date. An equal or later **End** stays in place. Editing **End** never changes **Start**.
- An accepted Save changes this entry only. Start and End are inclusive calendar dates. Working days, other time off and closures leave them as entered. An edit that ends before the current company week can leave the forward list.
- When both dates form a valid range, the form shows the inclusive calendar-day count beneath them and updates it as the dates change.

## User flow

```mermaid
flowchart TD
  Row["Choose Edit on a personal time-off entry"] --> Form["Update the permitted fields"]
  Form -->|Move Start past End| Align["Move the end to the new start"]
  Align --> Form
  Form -->|Cancel| Closed["Discard the unsent draft"]
  Form -->|Save| Check["Check the fields and the opening entry"]
  Check -->|invalid| Field["Correct the marked field"]
  Check -->|stale| Stale["Reopen to edit the latest version"]
  Check -->|unchanged| Closed
  Check -->|accepted| Saved["One entry changes; other occurrences remain"]
  Check -->|refused| Error["See error and keep the draft"]
  Check -->|unconfirmed| Unknown["Check whether the entry changed"]
```
