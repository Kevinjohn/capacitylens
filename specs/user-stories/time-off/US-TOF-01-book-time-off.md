# US-TOF-01 — Book time off for a resource

As an Editor, I want to record personal time off so that the affected dates reduce the resource’s available capacity.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Time off → **Add time off**, or Schedule → Time off mode → eligible row **+** or an accepted lane gesture
**Documentation:** [time-off.md](../../docs/using/time-off.md)
**Source:** [TimeOffForm.tsx](../../../apps/frontend/src/components/time-off/TimeOffForm.tsx), [TimeOffRepeatFields.tsx](../../../apps/frontend/src/components/time-off/TimeOffRepeatFields.tsx)

## Acceptance criteria

A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** and keeps the form open.

| Field        | Control    | Required/default/conditions                                                                                                                                                                                                       |
| ------------ | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Resource     | Select     | Required. Blank on the Time off page; Schedule seeds the selected resource. Active people and enabled placeholders are available. A selected active placeholder is retained if its feature is off. External parties are excluded. |
| Start        | Date input | Required; defaults to today unless the entry point supplies a date                                                                                                                                                                |
| End          | Date input | Required; defaults to today unless the entry point supplies a date; cannot precede Start                                                                                                                                          |
| Type         | Select     | Defaults to Holiday; options Holiday, Sick, Unpaid or Other                                                                                                                                                                       |
| Repeat       | Select     | Defaults to Doesn’t repeat. See [time-off repeat](US-TOF-07-repeat-time-off.md) for the pattern choices, labels and preview.                                                                                                      |
| Repeat until | Date input | Required when repeating. See [time-off repeat](US-TOF-07-repeat-time-off.md) for defaults and limits.                                                                                                                             |
| Note         | Text input | Optional and blank initially, up to 1,000 characters. Editable for effective Owners and Admins.                                                                                                                                   |

- A single Save records an inclusive calendar span. Working days, other time off and closures leave these dates as entered. A Schedule draw uses separate gesture checks before opening the form.
- **Save** and the editors, including the Repeat controls, are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- If you move **Start** past **End**, **End** moves to the same date. An equal or later **End** stays in place. Editing **End** never changes **Start**.
- When both dates form a valid range, the form shows the inclusive calendar-day count beneath them and updates it as the dates change.
- An accepted entry appears in the forward list when it ends on or after the start of the current company week and its resource is visible.

## User flow

```mermaid
flowchart TD
  Page["Choose Add time off on the Time off page"] --> Form["Start with no resource and company Today for both dates"]
  Schedule["In Time off mode, use row + or draw on an eligible lane"] -->|draw blocked or cancelled| None["No form opens"]
  Schedule -->|row + or accepted draw| Seed["Open with resource and date span prefilled"]
  Form --> Edit["Choose resource, dates and type"]
  Seed --> Edit
  Edit -->|Move Start past End| Align["Move the end to the new start"]
  Align --> Edit
  Edit -->|Footer Cancel| Cancel["Dismiss the form; a dispatched save may finish"]
  Edit -->|choose a repeat| Repeat["Review time-off repeat options"]
  Edit -->|Save one entry| Send["Validate fields and submit"]
  Send -->|write blocked locally| Blocked["Keep the form open"]
  Send -->|accepted| Done["Close form; eligible entry appears in the forward list and Schedule"]
  Send -->|invalid or refused| Error["Review the error and keep the draft"]
  Send -->|unconfirmed| Unknown["Check whether the entry already exists"]
```
