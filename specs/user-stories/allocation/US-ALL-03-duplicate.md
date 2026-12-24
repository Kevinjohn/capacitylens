# US-ALL-03 — Duplicate an allocation

As an Editor, I want to duplicate an allocation so that I can reuse its resource, activity and dates without re-entering them.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`) → Work mode → work bar → Edit allocation → Duplicate on a non-series booking

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx)

## Acceptance criteria

- The Edit allocation dialog shows **Duplicate** only for an allocation that is not part of a repeating series.
- **Duplicate** submits a separate allocation from the form’s current values. A blank Note makes the copy without a note. An accepted copy closes the dialog and the original keeps its saved values.
- Duplicate validates the current form values, then resolves the current source. It fails if that source is missing. Invalid input or definite refusal creates no copy. If the response is uncertain, check the Schedule before trying again. Eligible Undo removes a created copy. Unlike **Save**, **Duplicate** does not refuse a form whose allocation changed after it opened. While the request is in progress, a pending bar appears only when something other than the dates differs from the saved allocation.
- A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** and keeps the editor open.

## User flow

```mermaid
flowchart TD
  A["Open a non-series allocation and optionally adjust the values"] -->|Duplicate| B{"Draft and first placement valid?"}
  A -->|Cancel| Closed["Close without asking for a copy"]
  B -->|no| Field["Read the form error, correct the draft and retry"]
  B -->|yes| Send["Request a separate booking"]
  Send -->|write blocked locally| Blocked["The form stays open without a save advisory"]
  Send -->|accepted| Done["Dialog closes and the copy appears"]
  Send -->|missing source or refusal| Error["Read the error; no copy was made"]
  Send -->|unconfirmed| Unknown["Check whether the copy exists before trying again"]
  Done -->|follow-up read fails| Refresh["Read error remains until a successful refresh"]
```
