# US-RES-12 — Add an external party

As an Editor, I want to add an external party so that collaborators without capacity can be listed for the team.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → External section → Add external party
**Documentation:** [Resources guide](../../docs/using/resources.md)
**Source:** [ExternalResourceSection.tsx](../../../apps/frontend/src/components/resources/ExternalResourceSection.tsx) · [ExternalForm.tsx](../../../apps/frontend/src/components/external/ExternalForm.tsx)

## Acceptance criteria

| Field      | Control    | Required/default/conditions                                     |
| ---------- | ---------- | --------------------------------------------------------------- |
| Company    | Text field | Required, initially blank, at least 2 letters or digits         |
| Descriptor | Text field | Optional, initially blank. Hint is **e.g. Print, Overflow dev** |

- When **Show external resources** is enabled, an Editor, Admin or Owner can choose **Add external party** or the empty-state action **Add an external party**.
- Short text is normalized on submit and limited to 100 Unicode characters. Disallowed characters or an overlong value produce a field error.
- **Save** submits the form. Field failures and refused saves keep the open draft available. Save and the editors are disabled while a request is pending. **Cancel** closes the form and a save already sent can still finish. An acknowledged addition appears in External and can be booked without counting toward capacity.

## User flow

```mermaid
flowchart TD
  OPEN["Choose Add external party in External"] --> DRAFT["Enter Company and optional Descriptor"]
  DRAFT -->|Cancel| CLOSE["Close form"]
  DRAFT -->|Save| SAVE{"Save outcome"}
  SAVE -->|Invalid fields| FIELD["Form stays open with an error"]
  SAVE -->|Request refused or outcome unknown| ERROR["Open form reports a problem. Check planning status before retrying"]
  SAVE -->|Acknowledged| DONE["External party appears with no tracked capacity"]
  SAVE -->|Cancel while saving| CLOSE
  DONE -->|Planning refresh still outstanding| WAIT["Wait for the current planning read before another edit"]
  SAVE -->|Create blocked| OPENFORM["Form stays open"]
```

## Code flow

```mermaid
flowchart TD
  ENTRY["ExternalResourceSection AddButton or empty action opens ExternalForm"] --> ACTION{"Form action"}
  ACTION -->|Cancel| CLOSE["Close form"]
  ACTION -->|Save| FORM["useEditSubmit calls prepare: ExternalForm prepareSave parses Company and Descriptor and builds the external patch"]
  FORM -->|Invalid draft| FIELD["Keep draft and show field error"]
  FORM -->|Prepared| CREATE{"addResource → buildResourceCreate"}
  CREATE -->|Blocked| HOLD["Keep form open"]
  CREATE -->|Prepared| SEND["sendPlanningIntent sends resource.create"]
  SEND --> WRITE["ResourceIntentService.save → writeEntity. Validate external fields and fixed capacity defaults, then insert the scoped resource"]
  WRITE -->|Valid current receipt| ACCEPT["acceptReceipt reconciles rows and history through the shared receipt fast path or fallback read. useEditSubmit can close"]
  SEND -->|Refused or unconfirmed| ERROR["useEditSubmit shows form error if still open"]
  SEND -->|Context departed| DROP["Current company does not receive old receipt rows"]
```

The patch supplies neutral grey and fixed external-kind defaults. The server validates the external kind. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for server checks, receipt handling and when writing becomes available again.

**Code references:** [Company feature gate](../../../apps/frontend/src/components/resources/ResourceListContent.tsx#L26) · [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx#L22) · [ExternalResourceSection.tsx](../../../apps/frontend/src/components/resources/ExternalResourceSection.tsx#L21) · [ExternalForm.tsx](../../../apps/frontend/src/components/external/ExternalForm.tsx#L76) · [Cancel button](../../../apps/frontend/src/components/common/FormButtons.tsx#L17) · [useEditSubmit.ts](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44) · [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L197) · [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L315)

- [ResourceIntentService.save](../../../apps/backend/app/services/planning/handlers/resource_intent_service.ts#L21)
- [EntityWriteService.writeEntity](../../../apps/backend/app/services/planning/entity_write_service.ts#L116)
