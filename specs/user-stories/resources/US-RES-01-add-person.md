# US-RES-01 — Add a person resource

As an Editor, I want to add a person with a role, working pattern and optional team details so that the schedule reflects their capacity.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource or Add your first resource
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx) · [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx)
**Coverage:** [Person creation reveals the saved engagement section](../../../apps/frontend/src/components/resources/ResourceList.test.tsx#L120)

## Acceptance criteria

| Field        | Control          | Required/default/conditions                                                                                                                                                  |
| ------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name         | Text field       | Required, initially blank, at least 2 letters or digits                                                                                                                      |
| Job title    | Text field       | Optional, initially blank                                                                                                                                                    |
| Discipline   | Picker           | Optional, initially blank with **— None —**. Shown when disciplines are enabled and there is an active option. See [Discipline assignment](US-RES-08-discipline-grouping.md) |
| Engagement   | Segmented choice | Studio or Supplementary, initially Studio                                                                                                                                    |
| Start date   | Date field       | Optional and inclusive, initially blank for no lower bound                                                                                                                   |
| End date     | Date field       | Optional and inclusive, initially blank for no upper bound. Cannot precede Start date                                                                                        |
| Working days | Weekday radios   | Monday–Friday Full day, Saturday and Sunday Not working. At least one day must be Full day or Half day                                                                       |

- Short text is normalized on submit and limited to 100 Unicode characters. Disallowed characters or an overlong value produce a field error.
- A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** on the affected field and keeps the form open.
- If you move **Start date** past a filled **End date**, **End date** moves to the same date. An equal or later End stays in place, and a blank End stays blank. Editing **End date** never changes **Start date**.
- If **End date** is earlier than the company's **Today**, saving asks **End date in the past** and **The end date is in the past. Was that intentional?** Choose **Yes** to continue saving or **No** to return to the form with the draft intact.
- **Save** submits the form. Field failures and refused saves keep the open draft available. Save and the editors are disabled while a request is pending. **Cancel** closes the form and a save already sent can still finish. An acknowledged addition appears in People and on eligible Schedule rows; if the roster is filtered to a group, it reveals the new person's engagement section when those groups are active.

## User flow

```mermaid
flowchart TD
  OPEN["Choose Add resource or Add your first resource"] --> DRAFT["Enter Name, optional details and working pattern"]
  DRAFT -->|Move a person’s Start date past a filled End date| Align["Move the end to the new start"]
  Align --> DRAFT
  DRAFT -->|Cancel| CLOSE["Close form"]
  DRAFT -->|Save| VALIDATE{"Fields and availability range valid?"}
  VALIDATE -->|No| FIELD["Form stays open with an error"]
  VALIDATE -->|Yes| SAVE{"End date is before company Today?"}
  SAVE -->|Yes| CONFIRM["Confirm End date in the past"]
  CONFIRM -->|Yes| SUBMIT["Continue saving the person"]
  CONFIRM -->|No| DRAFT
  SAVE -->|No| SUBMIT
  SUBMIT --> OUTCOME{"Save outcome"}
  OUTCOME -->|Request refused or outcome unknown| ERROR["Open form reports a problem. Check planning status before retrying"]
  OUTCOME -->|Acknowledged| DONE["Person appears in People and the roster reveals their engagement section when grouped"]
  OUTCOME -->|Cancel while saving| CLOSE
  OUTCOME -->|Write blocked| OPENFORM["Keep the form open"]
  DONE -->|Planning refresh still outstanding| WAIT["Wait for the current planning read before another edit"]
```
