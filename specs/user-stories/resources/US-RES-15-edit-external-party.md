# US-RES-15 — Edit an external party

As an Editor, I want to edit an external party’s company name and descriptor so that the team sees current collaborator details.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → External row → Edit
**Documentation:** [Resources guide](../../docs/using/resources.md#add-an-external-party)
**Source:** [ExternalResourceSection.tsx](../../../apps/frontend/src/components/resources/ExternalResourceSection.tsx) · [ExternalForm.tsx](../../../apps/frontend/src/components/external/ExternalForm.tsx)

## Acceptance criteria

| Field      | Control    | Required/default/conditions                                                                  |
| ---------- | ---------- | -------------------------------------------------------------------------------------------- |
| Company    | Text field | Required, prefilled with current company name, at least 2 letters or digits                  |
| Descriptor | Text field | Optional, prefilled with the saved descriptor or blank. Hint is **e.g. Print, Overflow dev** |

- **Show external resources** makes the row available for editing. Short text is normalized on submit and limited to 100 Unicode characters. Disallowed characters or an overlong value produce a field error.
- **Save** submits the form. Field failures and refused saves keep the open draft available. Save and the editors are disabled while a request is pending. **Cancel** closes the form and a save already sent can still finish. An unchanged draft can close without a mutation. If the row changed while open, close and reopen to reapply the edits.

## User flow

```mermaid
flowchart TD
  OPEN["Choose Edit in External"] --> DRAFT["Change Company or Descriptor"]
  DRAFT -->|Cancel| CLOSE["Close form"]
  DRAFT -->|Save| SAVE{"Save outcome"}
  SAVE -->|Invalid fields| FIELD["Form stays open with an error"]
  SAVE -->|Request refused or outcome unknown| ERROR["Open form reports a problem. Check planning status before retrying"]
  SAVE -->|Acknowledged| DONE["External row shows the accepted changes"]
  SAVE -->|Cancel while saving| CLOSE
  DONE -->|Planning refresh still outstanding| WAIT["Wait for the current planning read before another edit"]
  SAVE -->|Row changed| STALE["Close and reopen before trying again"]
  SAVE -->|Unchanged| CLOSE
```

## Code flow

```mermaid
flowchart TD
  ENTRY["ExternalResourceSection EditButton opens ExternalForm with opening row"] --> ACTION{"Form action"}
  ACTION -->|Cancel| CLOSE["Close form"]
  ACTION -->|Save| FORM["useEditSubmit calls prepare: ExternalForm prepareSave parses Company and Descriptor and builds the external patch"]
  FORM -->|Invalid draft| FIELD["Keep draft and show field error"]
  FORM -->|Prepared| STALE{"useEditSubmit opening basis still current?"}
  STALE -->|No| REOPEN["Show form error asking to reopen"]
  STALE -->|Yes| DIFF{"updateResource prepares a changed intent?"}
  DIFF -->|No intent or store blocked| CLOSE
  DIFF -->|Changed| SEND["sendPlanningIntent sends resource.update with opening updatedAt"]
  SEND --> WRITE["ResourceIntentService.save → writeEntity. Check opening row timestamp and external field rules before updating the scoped resource"]
  WRITE -->|Valid current receipt| ACCEPT["acceptReceipt reconciles rows and history through the shared receipt fast path or fallback read. useEditSubmit can close"]
  SEND -->|Refused or unconfirmed| ERROR["useEditSubmit shows form error if still open"]
  SEND -->|Context departed| DROP["Current company does not receive old receipt rows"]
```

The patch supplies neutral grey and external-kind defaults. `useFormLifetimeClose` prevents completion from closing a different opening. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for server checks, receipt handling and when writing becomes available again.

**Code references:** [Text validation](../../../apps/frontend/src/lib/validation.ts#L34) · [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx#L22) · [ExternalResourceSection.tsx](../../../apps/frontend/src/components/resources/ExternalResourceSection.tsx#L21) · [ExternalForm.tsx](../../../apps/frontend/src/components/external/ExternalForm.tsx#L76) · [Cancel button](../../../apps/frontend/src/components/common/FormButtons.tsx#L17) · [useEditSubmit.ts](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44) · [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L216) · [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L351)

- [ResourceIntentService.save](../../../apps/backend/app/services/planning/handlers/resource_intent_service.ts#L21)
- [EntityWriteService.writeEntity](../../../apps/backend/app/services/planning/entity_write_service.ts#L116)
