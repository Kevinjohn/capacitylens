# US-RES-05 — Set a resource's working days

As an Editor, I want to set a person’s working days so that the schedule calculates capacity correctly.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource or person row → Edit → Working days
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx) · [ResourceAvailabilityFields.tsx](../../../apps/frontend/src/components/resources/ResourceAvailabilityFields.tsx)

## Acceptance criteria

| Field        | Control        | Required/default/conditions                                                                                                                                                                                             |
| ------------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Working days | Weekday picker | People only. One radio choice per day: Full day, Half day or Not working. New person defaults to weekdays Full day and weekends Not working. Edits prefill saved choices. At least one day must be Full day or Half day |

- **Save** retains valid values; invalid values keep the form open with an error.

## User flow

```mermaid
flowchart TD
  A["Resources screen"] --> B["Add resource or edit a person"] --> C["Set each weekday Full day, Half day or Not working"] --> D["Save"]
  C -->|Cancel| Z["Close the form"]
  D -->|acknowledged| E["Acknowledged pattern changes effective capacity; existing allocations remain"]
  D -->|invalid fields, including all days Not working| F["Correct the marked fields"]
  D -->|Refused or unconfirmed| ERR["Open draft shows the error. Check planning status before retrying"]
  D -->|Cancel while saving| Z
  D -->|stale opening row| Reopen["Reopen on the latest row"]
  D -->|unchanged edit| Z
  D -->|create blocked| Hold["Keep the form open"]
```

## Code flow

```mermaid
flowchart TD
  OPEN["ResourceList opens person ResourceForm through Add resource or Edit"] --> DRAFT["ResourceAvailabilityFields → WorkingDayPicker writes workingDays and halfDays"]
  DRAFT --> ACTION{"Form action"}
  ACTION -->|Cancel| CLOSE["Close form"]
  ACTION -->|Save| LOCAL{"useResourceSubmit → useEditSubmit → prepareResourceSave"}
  LOCAL -->|Invalid draft| DRAFTERR["Show field error and keep draft"]
  LOCAL -->|Prepared| BASIS{"useEditSubmit checks opening row for edits"}
  BASIS -->|stale| STALE["Keep draft and ask to reopen"]
  BASIS -->|current edit or create| PAYLOAD{"saveResource chooses add or update"}
  PAYLOAD -->|New person| CREATE["addResource checks local read-only access"]
  PAYLOAD -->|Changed existing person| UPDATE["updateResource sends resource.update with opening updatedAt"]
  PAYLOAD -->|Unchanged edit| CLOSE
  CREATE -->|read-only| KEEP["Keep draft open"]
  CREATE -->|write access| SERVER{"sendPlanningIntent checks readiness and sends the resource intent"}
  UPDATE --> SERVER
  SERVER -->|Local readiness error| ERROR
  SERVER -->|Refused or unconfirmed| ERROR["Report the write problem if the form is still open"]
  SERVER -->|Valid current receipt| COMMIT["acceptReceipt reconciles rows and history through the shared receipt fast path or fallback read. Form can close"]
  COMMIT --> WEEK["buildCapacitySection → resolveEffectiveWorkingWeek intersects company and personal working days"]
  WEEK --> CALC["buildDayCapacity derives availability and utilisation from effective calendar and existing load"]
```

Owner, Admin and Editor can write planning data. Viewer and view-as-member lack write authority. An unchanged edit yields no intent. Save and the editors are disabled while saving. Footer Cancel remains enabled and a dispatched save can still finish. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for server checks, form acknowledgement and subsequent write readiness. The person form seeds weekdays as full days on create and saved states on edit. `validateWorkingDays` requires a working day, and the server enforces a nonempty working pattern with half-days within it. No company-day overlap yields an effective week with no working days. The resource write leaves existing bookings in place. A regular allocation consumes no hours on a weekday removed from the effective week. Reducing a still-working day from Full day to Half day can flag its existing load as over capacity.

**Code references:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx#L22) · [ResourceListContent.tsx](../../../apps/frontend/src/components/resources/ResourceListContent.tsx#L26) · [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx#L197) · [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx#L58) · [useResourceFormState.ts](../../../apps/frontend/src/components/resources/useResourceFormState.ts#L48) · [useResourceSubmit.ts](../../../apps/frontend/src/components/resources/useResourceSubmit.ts#L184) · [useResourceSubmit.ts](../../../apps/frontend/src/components/resources/useResourceSubmit.ts#L116) · [useResourceSubmit.ts](../../../apps/frontend/src/components/resources/useResourceSubmit.ts#L155) · [entity_rules.ts](../../../apps/backend/app/services/planning/entity_rules.ts#L129) · [useEditSubmit.ts](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44) · [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L197) · [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L216) · [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L315) · [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L351) · [sendPlanningIntent](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L138) · [Planning transport](../../../apps/frontend/src/data/planning/planningTransport.ts#L41) · [Planning mutation route](../../../apps/backend/start/routes/planning.ts#L16) · [Mutation controller](../../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../../apps/backend/app/services/planning_service.ts#L233) · [Company write authority](../../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../../apps/frontend/src/data/planning/planningCache.ts#L465) · [ResourceAvailabilityFields.tsx](../../../apps/frontend/src/components/resources/ResourceAvailabilityFields.tsx#L26) · [WorkingDayPicker.tsx](../../../apps/frontend/src/components/common/fields/WorkingDayPicker.tsx#L127) · [validation.ts](../../../apps/frontend/src/lib/validation.ts#L77) · [capacity.ts](../../../packages/shared/src/lib/capacity.ts#L182) · [workingWeek.ts](../../../packages/shared/src/lib/workingWeek.ts#L87) · [capacity.ts](../../../packages/shared/src/lib/capacity.ts#L55) · [ResourceForm.test.tsx](../../../apps/frontend/src/components/resources/ResourceForm.test.tsx#L697)
