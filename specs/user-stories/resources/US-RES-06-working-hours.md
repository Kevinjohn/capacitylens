# US-RES-06 — Use fixed resource working hours

As an Editor, I want capacity to use fixed Full day, Half day and Not working values so that each working day contributes its defined capacity.

**Status:** Current — resource forms use fixed capacity through working-day choices; the legacy hours field is not editable.
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource or person row → Edit
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx)

## Acceptance criteria

- No **Working hours / day** field appears in person forms, and the resource list shows no hours-per-day text.
- **Full day** represents 8 hours, **Half day** 4 hours and **Not working** 0 hours. New people receive 8 in the compatibility field. Editing a person preserves their stored legacy number, such as 6. Schedule capacity uses the fixed weekday values separately.

## User flow

```mermaid
flowchart TD
  A["Add or edit person"] --> B["Choose Full day, Half day or Not working"] --> C["Save working pattern"]
  B -->|Cancel| Z["Close the form"]
  C -->|Saved| D["Schedule uses fixed 8, 4 or 0 hour capacity"]
  D --> E["Resource list omits hours-per-day text"]
  C -->|invalid fields| Field["Correct the marked fields"]
  C -->|Refused or unconfirmed| ERR["Open draft shows the error. Check planning status before retrying"]
  C -->|Cancel while saving| Z
  C -->|stale opening row| Reopen["Reopen on the latest row"]
  C -->|unchanged edit| Z
  C -->|create blocked| Hold["Keep the form open"]
```

## Code flow

```mermaid
flowchart TD
  OPEN["ResourceList opens person ResourceForm through Add resource or Edit"] --> DRAFT["ResourceForm has no numeric daily hours control"]
  DRAFT --> ACTION{"Form action"}
  ACTION -->|Cancel| CLOSE["Close form"]
  ACTION -->|Save| LOCAL{"useResourceSubmit → useEditSubmit → prepareResourceSave"}
  LOCAL -->|Invalid draft| DRAFTERR["Show field error and keep draft"]
  LOCAL -->|Prepared| BASIS{"useEditSubmit checks opening row for edits"}
  BASIS -->|stale| STALE["Keep draft and ask to reopen"]
  BASIS -->|current edit or create| PAYLOAD{"saveResource chooses add or update"}
  PAYLOAD -->|New person| CREATE["buildResourcePatch supplies FULL_DAY_HOURS to resource.create"]
  PAYLOAD -->|Changed existing person| UPDATE["buildResourcePatch preserves stored workingHoursPerDay. updateResource sends only changes"]
  PAYLOAD -->|Unchanged edit| CLOSE
  CREATE -->|blocked| KEEP["Keep draft open"]
  CREATE -->|ready to send| SERVER{"sendPlanningIntent sends typed resource intent"}
  UPDATE --> SERVER
  SERVER -->|Refused or unconfirmed| ERROR["Report the write problem if the form is still open"]
  SERVER -->|Valid current receipt| COMMIT["acceptReceipt reconciles rows and history through the shared receipt fast path or fallback read. Form can close"]
  COMMIT --> CAP["buildCapacitySection calculates available hours through buildDayCapacity"]
  CAP --> HOURS["resolveScheduledHoursForWeekday uses fixed 8 / 4 / 0, with dates, time off and closures in availability"]
  COMMIT --> META["useResourceListModel.buildMetadata omits hours text"]
```

Owner, Admin and Editor can write planning data. Viewer and view-as-member lack write authority. An unchanged edit yields no intent. Save and the editors are disabled while saving. Footer Cancel remains enabled and a dispatched save can still finish. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for server checks, form acknowledgement and subsequent write readiness. The compatibility field is carried through the person edit even for a stored six-hour day. Available capacity follows the effective working week and fixed weekday values. The date-aware scheduled-hours helper is `resolveScheduledHoursOnDay`; capacity adds time off and closure rules through `resolveAvailableHoursForWeekday`.

**Code references:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx#L22) · [ResourceListContent.tsx](../../../apps/frontend/src/components/resources/ResourceListContent.tsx#L26) · [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx#L197) · [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx#L58) · [useResourceFormState.ts](../../../apps/frontend/src/components/resources/useResourceFormState.ts#L48) · [useResourceSubmit.ts](../../../apps/frontend/src/components/resources/useResourceSubmit.ts#L184) · [useResourceSubmit.ts](../../../apps/frontend/src/components/resources/useResourceSubmit.ts#L116) · [useResourceSubmit.ts](../../../apps/frontend/src/components/resources/useResourceSubmit.ts#L155) · [entity_rules.ts](../../../apps/backend/app/services/planning/entity_rules.ts#L129) · [useEditSubmit.ts](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44) · [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L197) · [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L216) · [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L315) · [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L351) · [sendPlanningIntent](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L138) · [Planning transport](../../../apps/frontend/src/data/planning/planningTransport.ts#L41) · [Planning mutation route](../../../apps/backend/start/routes/planning.ts#L16) · [Mutation controller](../../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../../apps/backend/app/services/planning_service.ts#L233) · [Company write authority](../../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../../apps/frontend/src/data/planning/planningCache.ts#L465) · [availability.ts](../../../packages/shared/src/lib/capacity/availability.ts#L43) · [workingWeek.ts](../../../packages/shared/src/lib/workingWeek.ts#L87) · [capacity.ts](../../../packages/shared/src/lib/capacity.ts#L182) · [availability.ts](../../../packages/shared/src/lib/capacity/availability.ts#L113) · [useResourceListModel.ts](../../../apps/frontend/src/components/resources/useResourceListModel.ts#L71) · [ResourceForm.test.tsx](../../../apps/frontend/src/components/resources/ResourceForm.test.tsx#L675)
