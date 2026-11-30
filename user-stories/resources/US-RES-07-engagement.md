# US-RES-07 — Studio or Supplementary engagement

As an Editor, I want to classify a person as Studio or Supplementary so that the roster groups them correctly.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource or person row → Edit → Engagement
**Documentation:** [Guide](../../docs-src/using/resources.md)
**Source:** [ResourceForm.tsx](../../apps/frontend/src/components/resources/ResourceForm.tsx)

## Acceptance criteria

| Field      | Control          | Required/default/conditions                                                                                        |
| ---------- | ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| Engagement | Segmented choice | People only. Studio or Supplementary. Defaults to Studio for new people and prefills the saved engagement on edit. |

- **Save** retains valid values; invalid values keep the form open with an error.

## User flow

```mermaid
flowchart TD
  A["Resources screen"] --> B["Edit person"] --> C["Choose Studio or Supplementary"] --> D["Save"]
  D -->|Acknowledged| E["Roster grouping reflects engagement"]
  B --> Z["Cancel closes the editor"]
  D -->|Refused or unconfirmed| ERR["Open draft shows the error. Check planning status before retrying"]
  D -->|Cancel while saving| Z
```

## Code flow

```mermaid
flowchart TD
  OPEN["ResourceList opens person ResourceForm through Add resource or Edit"] --> DRAFT["ResourceFields → buildResourceEngagementOptions → form.engagement"]
  DRAFT --> ACTION{"Form action"}
  ACTION -->|Cancel| CLOSE["Close form"]
  ACTION -->|Save| LOCAL{"useResourceSubmit → useEditSubmit → prepareResourceSave"}
  LOCAL -->|Invalid draft| DRAFTERR["Show field error and keep draft"]
  LOCAL -->|Stale opening row| STALE["Keep draft and ask to reopen"]
  LOCAL -->|Prepared| PAYLOAD{"saveResource chooses add or update"}
  PAYLOAD -->|New person| CREATE["addResource sends resource.create"]
  PAYLOAD -->|Changed existing person| UPDATE["updateResource sends resource.update with opening updatedAt"]
  PAYLOAD -->|Unchanged edit| CLOSE
  CREATE --> SERVER{"sendPlanningIntent sends typed resource intent"}
  UPDATE --> SERVER
  SERVER -->|Refused or unconfirmed| ERROR["Report the write problem if the form is still open"]
  SERVER -->|Valid current receipt| COMMIT["acceptReceipt may apply rows and attempts canonical read. Form can close"]
  COMMIT --> SPLIT{"hasResourceEngagementGrouping finds active Supplementary resources?"}
  SPLIT -->|Yes| SECTIONS["partitionResources and PeopleSections show Studio and Supplementary"]
  SPLIT -->|No| SINGLE["PeopleSections uses the combined people list"]
  COMMIT --> SCHEDULE["buildSchedulerModel uses hasSupplementaryResources for otherwise ungrouped rows"]
```

Owner, Admin and Editor can write planning data. Viewer and view-as-member lack write authority. An unchanged edit yields no intent. Save and the editors are disabled while saving. Footer Cancel remains enabled and a dispatched save can still finish. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for server checks, form acknowledgement and subsequent write readiness. The person form defaults to Studio and preselects saved engagement on edit. `buildResourcePatch` keeps stored Employment. Placeholder and external forms omit Engagement and use Studio in their writes. Schedule still forms applicable discipline bands.

**Code references:** [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx#L16) · [ResourceListContent.tsx](../../apps/frontend/src/components/resources/ResourceListContent.tsx#L24) · [ResourceForm.tsx](../../apps/frontend/src/components/resources/ResourceForm.tsx#L197) · [ResourceForm.tsx](../../apps/frontend/src/components/resources/ResourceForm.tsx#L58) · [useResourceFormState.ts](../../apps/frontend/src/components/resources/useResourceFormState.ts#L48) · [useResourceSubmit.ts](../../apps/frontend/src/components/resources/useResourceSubmit.ts#L184) · [useResourceSubmit.ts](../../apps/frontend/src/components/resources/useResourceSubmit.ts#L116) · [useResourceSubmit.ts](../../apps/frontend/src/components/resources/useResourceSubmit.ts#L155) · [entity_rules.ts](../../apps/backend/app/services/planning/entity_rules.ts#L129) · [useEditSubmit.ts](../../apps/frontend/src/hooks/useEditSubmit.ts#L44) · [typedPlanningActions.ts](../../apps/frontend/src/store/typedPlanningActions.ts#L197) · [typedPlanningActions.ts](../../apps/frontend/src/store/typedPlanningActions.ts#L216) · [planningIntents.ts](../../apps/frontend/src/data/planning/planningIntents.ts#L315) · [planningIntents.ts](../../apps/frontend/src/data/planning/planningIntents.ts#L351) · [sendPlanningIntent](../../apps/frontend/src/store/slices/planningSessionSlice.ts#L138) · [Planning transport](../../apps/frontend/src/data/planning/planningTransport.ts#L41) · [Planning route](../../apps/backend/start/routes/planning.ts#L15) · [Mutation controller](../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../apps/backend/app/services/planning_service.ts#L233) · [Company write authority](../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../apps/frontend/src/data/planning/planningCache.ts#L465) · [metadata.ts](../../apps/frontend/src/lib/metadata.ts#L125) · [selectors.ts](../../apps/frontend/src/store/selectors.ts#L57) · [useResourceListModel.ts](../../apps/frontend/src/components/resources/useResourceListModel.ts#L16) · [schedulerModel.ts](../../apps/frontend/src/components/scheduler/schedulerModel.ts#L132) · [ResourceForm.test.tsx](../../apps/frontend/src/components/resources/ResourceForm.test.tsx#L626) · [ResourceList.test.tsx](../../apps/frontend/src/components/resources/ResourceList.test.tsx#L179)
