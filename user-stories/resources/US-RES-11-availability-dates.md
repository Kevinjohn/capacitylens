# US-RES-11 — Set a person's availability dates

As an Editor, I want to set a person’s availability dates so that capacity is zero outside their available period.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource or person row → Edit → Start date / End date
**Documentation:** [Guide](../../docs-src/using/resources.md)
**Source:** [ResourceForm.tsx](../../apps/frontend/src/components/resources/ResourceForm.tsx) · [ResourceAvailabilityFields.tsx](../../apps/frontend/src/components/resources/ResourceAvailabilityFields.tsx)

## Acceptance criteria

| Field      | Control    | Required/default/conditions                                                       |
| ---------- | ---------- | --------------------------------------------------------------------------------- |
| Start date | Date field | People only. Optional, inclusive, initially blank on create and prefilled on edit |
| End date   | Date field | People only. Optional, inclusive, initially blank on create and prefilled on edit |

- **Save** accepts a blank bound and rejects an End date before Start date. Clearing a saved date makes that side unbounded.
- A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** on the affected field and keeps the form open.

## User flow

```mermaid
flowchart TD
  A["Resources screen"] --> B["Add resource or edit a person"] --> C["Set optional Start date and End date"] --> D["Save"]
  C -->|Cancel| Z["Close the form"]
  D -->|acknowledged| E["Capacity is zero outside inclusive range"]
  D -->|invalid or reversed range| F["Form stays open with error"]
  D -->|Refused or unconfirmed| ERR["Open draft shows the error. Check planning status before retrying"]
  D -->|Cancel while saving| Z
  D -->|stale opening row| Reopen["Reopen on the latest row"]
  D -->|unchanged edit| Z
  D -->|create blocked| Hold["Keep the form open"]
```

## Code flow

```mermaid
flowchart TD
  OPEN["ResourceList opens person ResourceForm through Add resource or Edit"] --> DRAFT["ResourceAvailabilityFields writes firstAvailableDate and lastAvailableDate"]
  DRAFT --> ACTION{"Form action"}
  ACTION -->|Cancel| CLOSE["Close form"]
  ACTION -->|Save| LOCAL{"useResourceSubmit → useEditSubmit → prepareResourceSave"}
  LOCAL -->|Invalid draft| DRAFTERR["Show field error and keep draft"]
  LOCAL -->|Prepared| BASIS{"useEditSubmit checks opening row for edits"}
  BASIS -->|stale| STALE["Keep draft and ask to reopen"]
  BASIS -->|current edit or create| PAYLOAD{"saveResource chooses add or update"}
  PAYLOAD -->|New person| CREATE["buildResourceCreate sends supplied dates or null"]
  PAYLOAD -->|Changed person| UPDATE["buildResourceUpdate sends changes, using null for cleared dates"]
  PAYLOAD -->|Unchanged edit| CLOSE
  CREATE -->|blocked| KEEP["Keep draft open"]
  CREATE -->|ready to send| SERVER{"sendPlanningIntent sends typed resource intent"}
  UPDATE --> SERVER
  SERVER -->|Refused or unconfirmed| ERROR["Report the write problem if the form is still open"]
  SERVER -->|Valid current receipt| COMMIT["acceptReceipt reconciles rows and history through the shared receipt fast path or fallback read. Form can close"]
  COMMIT --> CAP["buildCapacitySection applies inclusive availability bounds to capacity and preserves existing booking load"]
  COMMIT --> PLACE{"A later allocation write proposes a new or changed placement?"}
  PLACE -->|Yes| CHECK["assertAllocationPlacement checks scheduled days against availability bounds"]
  PLACE -->|Unchanged assignment, dates and override| BYPASS["Availability placement check returns early"]
  CHECK -->|Outside bounds| REFUSE["Reject placement, including with Ignore working days"]
```

Owner, Admin and Editor can write planning data. Viewer and view-as-member lack write authority. An unchanged edit yields no intent. Save and the editors are disabled while saving. Footer Cancel remains enabled and a dispatched save can still finish. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for server checks, form acknowledgement and subsequent write readiness. Dates default to blank on create and use the saved values on edit. `prepareResourceSave` rejects reversed dates, and the server verifies valid ISO calendar dates and ordering. Resource edits do not rewrite existing allocations. With Ignore working days, the placement check considers all calendar days.

**Code references:** [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx#L16) · [ResourceListContent.tsx](../../apps/frontend/src/components/resources/ResourceListContent.tsx#L26) · [ResourceForm.tsx](../../apps/frontend/src/components/resources/ResourceForm.tsx#L197) · [ResourceForm.tsx](../../apps/frontend/src/components/resources/ResourceForm.tsx#L58) · [useResourceFormState.ts](../../apps/frontend/src/components/resources/useResourceFormState.ts#L48) · [useResourceSubmit.ts](../../apps/frontend/src/components/resources/useResourceSubmit.ts#L184) · [useResourceSubmit.ts](../../apps/frontend/src/components/resources/useResourceSubmit.ts#L116) · [useResourceSubmit.ts](../../apps/frontend/src/components/resources/useResourceSubmit.ts#L155) · [entity_rules.ts](../../apps/backend/app/services/planning/entity_rules.ts#L129) · [useEditSubmit.ts](../../apps/frontend/src/hooks/useEditSubmit.ts#L44) · [typedPlanningActions.ts](../../apps/frontend/src/store/typedPlanningActions.ts#L197) · [typedPlanningActions.ts](../../apps/frontend/src/store/typedPlanningActions.ts#L216) · [planningIntents.ts](../../apps/frontend/src/data/planning/planningIntents.ts#L315) · [planningIntents.ts](../../apps/frontend/src/data/planning/planningIntents.ts#L351) · [sendPlanningIntent](../../apps/frontend/src/store/slices/planningSessionSlice.ts#L138) · [Planning transport](../../apps/frontend/src/data/planning/planningTransport.ts#L41) · [Planning mutation route](../../apps/backend/start/routes/planning.ts#L16) · [Mutation controller](../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../apps/backend/app/services/planning_service.ts#L233) · [Company write authority](../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../apps/frontend/src/data/planning/planningCache.ts#L465) · [ResourceAvailabilityFields.tsx](../../apps/frontend/src/components/resources/ResourceAvailabilityFields.tsx#L25) · [domain.ts](../../apps/backend/app/services/planning/entity_validation/domain.ts#L178) · [capacity.ts](../../packages/shared/src/lib/capacity.ts#L182) · [availability.ts](../../packages/shared/src/lib/capacity/availability.ts#L113) · [placement.ts](../../packages/shared/src/domain/placement.ts#L20) · [resourceAvailability.ts](../../packages/shared/src/domain/resourceAvailability.ts#L24) · [availability.spec.ts](../../apps/backend/tests/functional/planning/availability.spec.ts#L103)
