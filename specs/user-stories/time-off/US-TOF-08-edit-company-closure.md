# US-TOF-08 — Edit a company closure

As an Editor, I want to update a company closure so that its name and dates reflect the current company calendar.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Time off → Company closures → Edit on a visible closure

**Documentation:** [time-off.md](../../docs/using/time-off.md)

**Source:** [ClosureForm.tsx](../../../apps/frontend/src/components/time-off/ClosureForm.tsx)

## Acceptance criteria

A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** and keeps the form open.

| Field | Control    | Required/default/conditions                                                                                        |
| ----- | ---------- | ------------------------------------------------------------------------------------------------------------------ |
| Name  | Text input | Required. Prefilled with the current name. At least 2 letters or digits. Up to 100 characters after normalization. |
| Start | Date input | Required. Prefilled with saved Start.                                                                              |
| End   | Date input | Required. Prefilled with saved End. Cannot precede Start.                                                          |

- A closure is one inclusive company-calendar span. The form has no Resource or Repeat fields.
- **Save** is disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- If you move **Start** past **End**, **End** moves to the same date. An equal or later **End** stays in place. Editing **End** never changes **Start**.
- The Schedule band and capacity change apply to people and placeholders, including dates with personal absences. The edited closure can leave the forward list.

## User flow

```mermaid
flowchart TD
  Entry["Open Edit closure in Time off → Company closures"] --> Form["Set a name and literal Start and End dates"]
  Form -->|Move Start past End| Align["Move the end to the new start"]
  Align --> Form
  Form -->|Footer Cancel| Closed["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Check["Check the fields"]
  Check -->|invalid| Error["Correct the marked fields"]
  Check -->|stale| Stale["Reopen to edit the latest version"]
  Check -->|unchanged| Closed
  Check -->|accepted| Saved["Closure band and tracked capacity reflect the saved span"]
  Check -->|refused| Refused["See the error and keep the draft"]
  Check -->|unconfirmed| Unknown["Check whether the closure saved"]
```
