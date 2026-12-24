# US-RES-03 — Edit a resource's fields

As an Editor, I want to edit a resource’s details so that the roster and schedule stay accurate.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → resource row → Edit
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx) · [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx) · [ResourceAvailabilityFields.tsx](../../../apps/frontend/src/components/resources/ResourceAvailabilityFields.tsx)

## Acceptance criteria

- After a successful engagement change from a selected group, Resources shows the person’s new group. **All** stays selected when editing from **All**.

| Field                  | Control          | Required/default/conditions                                                                                                                                                |
| ---------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name / Name (optional) | Text field       | Prefilled. Required for a person and optional for a placeholder; when given, at least 2 letters or digits                                                                  |
| Job title              | Text field       | Optional, prefilled                                                                                                                                                        |
| Discipline             | Picker           | Prefilled or **— None —** when unassigned. Shown when disciplines are enabled and there is an active option. See [Discipline assignment](US-RES-08-discipline-grouping.md) |
| Engagement             | Segmented choice | People only. Prefilled with Studio or Supplementary                                                                                                                        |
| Bound project          | Picker           | Placeholders only. Required and prefilled. Active scoped options use projected Client / Project labels. An unavailable current project is retained as a disabled option    |
| Start date / End date  | Date fields      | People only. Prefilled or blank. Optional and inclusive. End date cannot precede Start date                                                                                |
| Working days           | Weekday radios   | People only. Prefilled. At least one day must be Full day or Half day                                                                                                      |

- Short text is normalized on submit and limited to 100 Unicode characters. Disallowed characters or an overlong value produce a field error.
- A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** on the affected field and keeps the form open.
- If you move **Start date** past a filled **End date**, **End date** moves to the same date. An equal or later End stays in place, and a blank End stays blank. Editing **End date** never changes **Start date**.
- When a person's **End date** changes to before the company's **Today**, Save asks **End date in the past** and **The end date is in the past. Was that intentional?** **Yes** continues saving; **No** returns to the form with its draft intact. Keeping an already past End date while editing another field does not ask again.
- **Save** submits the form. Field failures and refused saves keep the open draft available. Save and the editors are disabled while a request is pending. **Cancel** closes the form and a save already sent can still finish. An unchanged draft can close without a mutation. If the row changed while open, close and reopen to reapply the edits.
- Clearing availability dates removes those bounds. The server can refuse a placeholder project change that conflicts with its existing bookings.

## User flow

```mermaid
flowchart TD
  OPEN["Choose Edit on a person or placeholder"] --> DRAFT["Change the fields shown for that kind"]
  DRAFT -->|Move a person’s Start date past a filled End date| Align["Move the end to the new start"]
  Align --> DRAFT
  DRAFT -->|Cancel| CLOSE["Close form"]
  DRAFT -->|Save| VALIDATE{"Fields and availability range valid?"}
  VALIDATE -->|No| FIELD["Form stays open with an error"]
  VALIDATE -->|Yes| PAST{"Person End date changed to before company Today?"}
  PAST -->|Yes| CONFIRM["Confirm End date in the past"]
  CONFIRM -->|No| DRAFT
  CONFIRM -->|Yes| SUBMIT["Continue saving the edits"]
  PAST -->|No, including placeholder or unchanged past date| SUBMIT
  SUBMIT --> SAVE{"Save outcome"}
  SAVE -->|Request refused or outcome unknown| ERROR["Open form reports a problem. Check planning status before retrying"]
  SAVE -->|Acknowledged| DONE["Current row and Schedule can show the changes"]
  SAVE -->|Cancel while saving| CLOSE
  DONE -->|Planning refresh still outstanding| WAIT["Wait for the current planning read before another edit"]
  SAVE -->|Row changed| STALE["Close and reopen before trying again"]
  SAVE -->|Unchanged| CLOSE
```
