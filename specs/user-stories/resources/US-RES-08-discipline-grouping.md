# US-RES-08 — Group a resource under a discipline

As an Editor, I want to assign or change a resource’s discipline so that schedule grouping reflects the team.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource, Add placeholder (when enabled) or Edit on either kind → Discipline
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx) · [selectors.ts](../../../apps/frontend/src/store/selectors.ts)

## Acceptance criteria

- **Discipline** appears when **Use disciplines** is enabled and there is an active option. The picker lists active disciplines and prefills the existing assignment. On a new or unassigned draft, **— None —** is a blank placeholder. Once assigned, the ordinary form offers another discipline as the way to change it. A hidden picker preserves the opening assignment.
- With disciplines enabled, an accepted assignment places the person or placeholder under its discipline on Schedule. Rows without a resolved discipline use the fallback band. When an active Supplementary person exists, fallback resource rows group by engagement.
- The API accepts a nullable discipline ID and validates any supplied reference against the company.

## User flow

```mermaid
flowchart TD
  A["Add or edit a person or enabled placeholder"] --> B{"Discipline picker available?"}
  B -->|Yes| C["Choose an active discipline or leave an unassigned draft blank"]
  B -->|No| PRESERVE["Existing assignment stays as it was"]
  C --> D["Save"]
  PRESERVE --> D
  D -->|Acknowledged| E["Schedule uses the assigned discipline or the applicable fallback group"]
  A -->|Cancel| Z["Close the form"]
  D -->|invalid fields| Field["Correct the marked fields"]
  D -->|Refused or unconfirmed| ERR["Open draft shows the error. Check planning status before retrying"]
  D -->|Cancel while saving| Z
  D -->|stale opening row| Reopen["Reopen on the latest row"]
  D -->|unchanged edit| Z
  D -->|create blocked| Hold["Keep the form open"]
```

## Code flow

```mermaid
flowchart TD
  OPEN["ResourceList opens ResourceForm for a person or enabled placeholder"] --> DRAFT["ResourceFields checks Use disciplines and active options before rendering SelectField"]
  DRAFT --> ACTION{"Form action"}
  ACTION -->|Cancel| CLOSE["Close form"]
  ACTION -->|Save| LOCAL{"useResourceSubmit → useEditSubmit → prepareResourceSave"}
  LOCAL -->|Invalid draft| DRAFTERR["Show field error and keep draft"]
  LOCAL -->|Prepared| BASIS{"useEditSubmit checks opening row for edits"}
  BASIS -->|stale| STALE["Keep draft and ask to reopen"]
  BASIS -->|current edit or create| PAYLOAD{"saveResource chooses add or update"}
  PAYLOAD -->|New with selection or blank| CREATE["buildResourceCreate sends disciplineId or null"]
  PAYLOAD -->|Changed assignment| UPDATE["buildResourceUpdate sends changed disciplineId with opening updatedAt"]
  PAYLOAD -->|Unchanged edit| CLOSE
  CREATE -->|blocked| KEEP["Keep draft open"]
  CREATE -->|ready to send| SERVER{"sendPlanningIntent sends typed resource intent"}
  UPDATE --> SERVER
  SERVER -->|Refused or unconfirmed| ERROR["Report the write problem if the form is still open"]
  SERVER -->|Valid current receipt| COMMIT["acceptReceipt reconciles rows and history through the shared receipt fast path or fallback read. Form can close"]
  COMMIT --> GROUP{"buildResourceGroups sees disciplines enabled and assignment resolves?"}
  GROUP -->|Yes| BAND["buildDisciplineGroups places resource in the corresponding band"]
  GROUP -->|No| FALLBACK["Use unassigned, resource or engagement grouping as applicable"]
```

Owner, Admin and Editor can write planning data. Viewer and view-as-member lack write authority. An unchanged edit yields no intent. Save and the editors are disabled while saving. Footer Cancel remains enabled and a dispatched save can still finish. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for server checks, form acknowledgement and subsequent write readiness. The picker offers discipline ids. None is a blank placeholder on an unassigned draft, and there is no clear item for an existing assignment. A hidden control preserves the opening assignment. The API accepts a nullable discipline id and validates scoped references on write.

**Code references:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx#L22) · [ResourceListContent.tsx](../../../apps/frontend/src/components/resources/ResourceListContent.tsx#L26) · [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx#L197) · [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx#L58) · [useResourceFormState.ts](../../../apps/frontend/src/components/resources/useResourceFormState.ts#L48) · [useResourceSubmit.ts](../../../apps/frontend/src/components/resources/useResourceSubmit.ts#L184) · [useResourceSubmit.ts](../../../apps/frontend/src/components/resources/useResourceSubmit.ts#L116) · [useResourceSubmit.ts](../../../apps/frontend/src/components/resources/useResourceSubmit.ts#L155) · [entity_rules.ts](../../../apps/backend/app/services/planning/entity_rules.ts#L129) · [useEditSubmit.ts](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44) · [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L197) · [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L216) · [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L315) · [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L351) · [sendPlanningIntent](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L138) · [Planning transport](../../../apps/frontend/src/data/planning/planningTransport.ts#L41) · [Planning mutation route](../../../apps/backend/start/routes/planning.ts#L16) · [Mutation controller](../../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../../apps/backend/app/services/planning_service.ts#L233) · [Company write authority](../../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../../apps/frontend/src/data/planning/planningCache.ts#L465) · [selectors.ts](../../../apps/frontend/src/store/selectors.ts#L147) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L132) · [refs.ts](../../../packages/shared/src/domain/assertions/refs.ts#L216)
