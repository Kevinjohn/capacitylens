# US-RES-04 — Archive a resource

As an Editor, I want to archive a resource so that it leaves active views while its work remains retained.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → resource row → Archive {resource name}
**Documentation:** [Guide](../../docs-src/using/resources.md)
**Source:** [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx) · [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- Selecting **Archive {name}** opens **Archive resource?** with **Archive** and **Cancel** controls.
- The dialog reads **Archive "{name}"? They will be hidden from the schedule.** and notes that Editors, Admins and Owners can restore them and only Owners and Admins can anonymise them. It shows no count of affected records.
- After confirmation, the resource leaves its active section and the Schedule. Its allocations and time off remain available for recovery.
- **Cancel** closes the dialog without archiving. **Archive** queues the change and closes the confirmation immediately. If the company has changed before dispatch, the queued action is skipped.
- The archived record appears in its archived section with a **Restore** control.

## User flow

```mermaid
flowchart TD
  A["Resources screen"] --> B["Archive resource row"] --> C["Archive resource? confirmation"]
  C -->|Cancel| A
  C -->|Archive| QUEUE["Confirmation closes while the request queues"]
  QUEUE -->|Acknowledged| D["Resource leaves active views and becomes available under its archived section"]
  QUEUE -->|Refused or unconfirmed| F["Notice shows the problem. Check the current planning data before retrying"]
  QUEUE -->|Company left before dispatch| OUT["No archive starts"]
```

## Code flow

```mermaid
flowchart TD
  ENTRY["ResourceList archive button opens ConfirmRemoveDialog"] --> CHOICE{"Confirmation action"}
  CHOICE -->|Cancel| CLOSE["Close dialog"]
  CHOICE -->|Archive| QUEUE["ConfirmRemoveDialog closes as useLifecycleOperations queues the action"]
  QUEUE --> SCOPE{"Original company still selected at dispatch?"}
  SCOPE -->|No| OUT["Skip dispatch"]
  SCOPE -->|Yes| SEND["sendPlanningIntent sends resource.archive with endsHistory"]
  SEND --> SERVER{"mutatePlanning checks planning authorization and revision. transitionLifecycle requires an active scoped row"}
  SERVER -->|Refused or unconfirmed| ERROR["useLifecycleOperations shows notice"]
  SERVER -->|Valid| WRITE["Set archivedAt and updatedAt on the target row. Commit revision and audit with projected receipt"]
  WRITE --> NEXT["acceptReceipt attempts current planning read. On resolution invalidateInactiveReads marks inactive queries stale"]
```

Owner, Admin and Editor can write planning data. Viewer and view-as-member lack write authority. Archive data is read through the Editor recovery section or the Owner/Admin inactive section. The active projection determines descendant visibility from retained links. People, placeholders and external parties use the same resource archive intent. It omits the page history ID and clears the previous planning history on commit. `transitionLifecycle` changes only the resource. See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for receipt and refresh outcomes and [Archived records](../REFERENCE.md#archived-records) for the distinct archive reads.

**Code references:** [queryClient.ts:217](../../apps/frontend/src/api/queryClient.ts#L217) · [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx#L16) · [dialogs.tsx](../../apps/frontend/src/components/common/dialogs.tsx#L189) · [useLifecycleOperations.ts](../../apps/frontend/src/hooks/useLifecycleOperations.ts#L51) · [planning_writer_service.ts](../../apps/backend/app/services/planning/planning_writer_service.ts#L73) · [projection.ts](../../packages/shared/src/domain/lifecycle/projection.ts#L36) · [sendPlanningIntent](../../apps/frontend/src/store/slices/planningSessionSlice.ts#L138) · [Planning transport](../../apps/frontend/src/data/planning/planningTransport.ts#L41) · [Planning mutation route](../../apps/backend/start/routes/planning.ts#L16) · [Mutation controller](../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../apps/backend/app/services/planning_service.ts#L233) · [Company write authority](../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../apps/frontend/src/data/planning/planningCache.ts#L465) · [Archive access split](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L317) · [Editor recovery controls](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L282) · [Editor recovery read](../../apps/backend/app/services/planning_service.ts#L181) · [useInactiveCompanyData.ts](../../apps/frontend/src/hooks/useInactiveCompanyData.ts#L17) · [Inactive state authority](../../apps/backend/app/controllers/company_state_controller.ts#L32) · [Ancestor lookup](../../apps/frontend/src/components/common/archivedEntityRows.ts#L74) · [Editor recovery projection](../../packages/shared/src/domain/lifecycle/archiveRecovery.ts#L25) · [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx#L48) · [ExternalResourceSection.tsx](../../apps/frontend/src/components/resources/ExternalResourceSection.tsx#L16)
