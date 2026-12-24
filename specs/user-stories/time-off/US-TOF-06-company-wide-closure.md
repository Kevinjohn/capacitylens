# US-TOF-06 — Record a named company closure

As an Editor, I want to record a company-wide closure so that people and placeholders share the same unavailable dates.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Time off → Company closures → Add closure
**Documentation:** [time-off.md](../../docs/using/time-off.md)
**Source:** [ClosureForm.tsx](../../../apps/frontend/src/components/time-off/ClosureForm.tsx)

## Acceptance criteria

A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** and keeps the form open.

| Field | Control    | Required/default/conditions                                                                     |
| ----- | ---------- | ----------------------------------------------------------------------------------------------- |
| Name  | Text input | Required. Starts blank. At least 2 letters or digits. Up to 100 characters after normalization. |
| Start | Date input | Required. Defaults to company Today.                                                            |
| End   | Date input | Required. Defaults to company Today and cannot precede Start.                                   |

- **Save** and the editors are disabled while a save is pending. Footer **Cancel** stays enabled, and a dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- If you move **Start** past **End**, **End** moves to the same date. An equal or later **End** stays in place. Editing **End** never changes **Start**.
- A closure is one inclusive company-calendar span. The form has no Resource or Repeat fields.
- The Schedule band and capacity change apply to people and placeholders, including dates with personal absences. Closure appears in the forward list when its end reaches the company week.

## User flow

```mermaid
flowchart TD
  Entry["Open Add closure in Time off → Company closures"] --> Form["Set a name and literal Start and End dates"]
  Form -->|Move Start past End| Align["Move the end to the new start"]
  Align --> Form
  Form -->|Cancel| Closed["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Check["Check the fields"]
  Check -->|invalid| Error["Correct the marked fields"]
  Check -->|blocked| Keep["Keep the form open"]
  Check -->|accepted| Saved["Closure band and tracked capacity reflect the saved span"]
  Check -->|refused| Refused["See the error and keep the draft"]
  Check -->|unconfirmed| Unknown["Check whether the closure saved"]
```
