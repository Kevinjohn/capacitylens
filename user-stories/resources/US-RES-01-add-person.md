# US-RES-01 — Add a person resource

As an Editor, I want to add a person with a role, working pattern and optional team details so that the schedule reflects their capacity.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource or Add your first resource
**Documentation:** [Guide](../../docs-src/using/resources.md)
**Source:** [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx) · [ResourceForm.tsx](../../apps/frontend/src/components/resources/ResourceForm.tsx)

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
- **Save** submits the form. Field failures and refused saves keep the open draft available. Save and the editors are disabled while a request is pending. **Cancel** closes the form and a save already sent can still finish. An acknowledged addition appears in People and on eligible Schedule rows.

## User flow

```mermaid
flowchart TD
  OPEN["Choose Add resource or Add your first resource"] --> DRAFT["Enter Name, optional details and working pattern"]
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
  OUTCOME -->|Acknowledged| DONE["Person appears in People"]
  OUTCOME -->|Cancel while saving| CLOSE
  OUTCOME -->|Write blocked| OPENFORM["Keep the form open"]
  DONE -->|Planning refresh still outstanding| WAIT["Wait for the current planning read before another edit"]
```

## Code flow

```mermaid
flowchart TD
  ENTRY["ResourceList opens person ResourceForm"] --> ACTION{"Form action"}
  ACTION -->|Cancel| CLOSE["Close form"]
  ACTION -->|Save| FORM["ResourceForm validates fields before preparing the write"]
  FORM -->|Invalid draft| FIELD["Keep draft and show field error"]
  FORM -->|Valid past End date| PAST{"shouldConfirmPastEndDate compares the end date with company Today"}
  PAST -->|Past date| CONFIRM["PastEndDateConfirmDialog asks whether the date was intentional"]
  CONFIRM -->|No| ENTRY
  CONFIRM -->|Yes| PREPARE["useResourceSubmit prepares person fields and availability patch"]
  PAST -->|Not past| PREPARE
  PREPARE --> CREATE{"addResource → buildResourceCreate"}
  CREATE -->|Blocked| HOLD["Keep form open"]
  CREATE -->|Prepared| SEND["sendPlanningIntent sends resource.create"]
  SEND --> WRITE["ResourceIntentService.save → writeEntity. Validate the person and working pattern, then insert the scoped resource"]
  WRITE -->|Valid current receipt| ACCEPT["acceptReceipt reconciles rows and history through the shared receipt fast path or fallback read. useEditSubmit can close"]
  SEND -->|Refused or unconfirmed| ERROR["useEditSubmit shows form error if still open"]
  SEND -->|Context departed| DROP["Current company does not receive old receipt rows"]
```

`useResourceSubmit` fences completion by the mounted dialog and submitted company. New people get permanent employment and the compatibility value of eight hours. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for server checks, receipt handling and when writing becomes available again.

**Code references:** [Text validation](../../apps/frontend/src/lib/validation.ts#L34) · [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx#L16) · [ResourceListContent.tsx](../../apps/frontend/src/components/resources/ResourceListContent.tsx#L26) · [ResourceForm.tsx](../../apps/frontend/src/components/resources/ResourceForm.tsx#L197) · [ResourceForm.tsx](../../apps/frontend/src/components/resources/ResourceForm.tsx#L58) · [Past end date comparison](../../apps/frontend/src/lib/pastEndDate.ts) · [Past end date confirmation](../../apps/frontend/src/components/common/dialogs.tsx#L255) · [Confirmation copy](../../apps/frontend/messages/en.json#L435) · [useResourceFormState.ts](../../apps/frontend/src/components/resources/useResourceFormState.ts#L48) · [useResourceSubmit.ts](../../apps/frontend/src/components/resources/useResourceSubmit.ts#L184) · [useResourceSubmit.ts](../../apps/frontend/src/components/resources/useResourceSubmit.ts#L116) · [useResourceSubmit.ts](../../apps/frontend/src/components/resources/useResourceSubmit.ts#L155) · [useResourceSubmit.ts](../../apps/frontend/src/components/resources/useResourceSubmit.ts#L52) · [ResourceAvailabilityFields.tsx](../../apps/frontend/src/components/resources/ResourceAvailabilityFields.tsx#L25) · [Cancel button](../../apps/frontend/src/components/common/FormButtons.tsx#L17) · [useEditSubmit.ts](../../apps/frontend/src/hooks/useEditSubmit.ts#L44) · [typedPlanningActions.ts](../../apps/frontend/src/store/typedPlanningActions.ts#L197) · [planningIntents.ts](../../apps/frontend/src/data/planning/planningIntents.ts#L315)

- [ResourceIntentService.save](../../apps/backend/app/services/planning/handlers/resource_intent_service.ts#L21)
- [EntityWriteService.writeEntity](../../apps/backend/app/services/planning/entity_write_service.ts#L116)
