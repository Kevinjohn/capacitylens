# US-RES-13 — Restore an archived resource

As an Editor, I want to restore an archived resource so that it returns to active resource views.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner); only Owner/Admin see full inactive data
**Entry:** Resources screen → archived resource row → Restore
**Documentation:** [Resources guide](../../docs-src/using/resources.md)
**Source:** [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx) · [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived resource has an accessible **Restore** control. A successful restore clears the direct archive. The resource and its eligible work can appear when the resource kind and its dependencies are visible.
- A row hidden only by an archived parent reads **Hidden because {type} {name} is archived.** and offers **View archived parent**, which opens the parent’s archived row; restoring the parent reveals descendants that remain active. A row whose parent was permanently deleted reads **Hidden because {type} {name} is deleted.** with no link. The Editor recovery list omits rows with deleted ancestry.

## User flow

```mermaid
flowchart TD
  A["Open archived resources below Resources"] --> B{"Archive state or access"}
  B -->|Direct archive| C["Select Restore"]
  B -->|Hidden only by an archived parent| E["Select View archived parent and restore the parent there"]
  B -->|Deleted ancestor shown to privileged readers| DELETED["No parent restoration from this row"]
  B -->|Access unavailable or archive read failed| LOAD["Archive actions unavailable. Editor read error is shown inline"]
  C -->|Acknowledged| D["Resource becomes active wherever its dependencies and kind are visible"]
  C -->|Refused or unconfirmed| G["Notice shows the problem. Check current planning data before retrying"]
  C -->|Company left before dispatch| OUT["No restore starts"]
```

## Code flow

```mermaid
flowchart TD
  ENTRY["ResourceList mounts ArchivedEntitySection"] --> ROLE{"Current company permissions"}
  ROLE -->|Owner or Admin| FULL["PrivilegedArchivedEntitySection → useInactiveCompanyData → includeInactive state read"]
  ROLE -->|Editor| REDACTED["ArchiveRecoverySection → useArchiveRecovery → readArchiveRecovery identities"]
  ROLE -->|Viewer or view-as-member| HIDDEN["No archive recovery controls"]
  FULL --> ROW{"Eligible archived row in this read?"}
  REDACTED --> ROW
  FULL -->|No inactive data available| NO["PrivilegedArchivedEntitySection omits its section"]
  REDACTED -->|Read error| INLINE["ArchiveRecoverySection renders inline alert"]
  ROW -->|Directly archived, Restore clicked| QUEUE["useExclusiveOperation → useLifecycleOperations.restore queues change"]
  QUEUE -->|Company unchanged| SEND["sendPlanningIntent sends resource.restore with endsHistory"]
  QUEUE -->|Company left| OUT["Skip dispatch"]
  ROW -->|Available archived parent link clicked| PARENT["Open parent list at archived row hash"]
  ROW -->|Hidden only by ancestor| ANCESTOR["No Restore on child. Parent link only where an archived parent can be opened"]
  SEND --> SERVER{"mutatePlanning checks planning authorization and revision. transitionLifecycle requires a scoped archived row"}
  SERVER -->|Refused or unconfirmed| ERROR["Show notice"]
  SERVER -->|Accepted| WRITE["Clear archivedAt on target row. Commit revision and audit with projected receipt"]
  WRITE --> NEXT["acceptReceipt attempts canonical read. On resolution invalidateInactiveReads marks archive queries stale"]
  NEXT --> RESULT["Resource, eligible bookings and time off return when their dependencies are visible."]
```

The Editor archive read is sensitive and checks `planning:write`; it omits rows with deleted ancestry. The Owner/Admin inactive read checks `members:manage` and projects data for the effective role. An already active row is a server `E_NO_CHANGE`; a deleted row cannot be restored with this command. `endsHistory` omits the history id. The list renders resource groups in both archive paths. A placeholder hidden by its archived project offers the available parent link. A directly archived placeholder can also be restored while still hidden by that project. The privileged inactive list can show a resolved deleted-parent message. The restored kind must still be enabled to appear in the active roster or Schedule. See [Archived records](../REFERENCE.md#archived-records) for the role-specific reads and [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for write and refresh outcomes.

**Code references:** [queryClient.ts:217](../../apps/frontend/src/api/queryClient.ts#L217) · [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx#L16) · [Archive access split](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L317) · [Editor recovery controls](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L282) · [Editor recovery read](../../apps/backend/app/services/planning_service.ts#L181) · [useInactiveCompanyData.ts](../../apps/frontend/src/hooks/useInactiveCompanyData.ts#L17) · [Inactive state authority](../../apps/backend/app/controllers/company_state_controller.ts#L32) · [Ancestor lookup](../../apps/frontend/src/components/common/archivedEntityRows.ts#L74) · [Editor recovery projection](../../packages/shared/src/domain/lifecycle/archiveRecovery.ts#L25) · [Editor query](../../apps/frontend/src/hooks/useArchiveRecovery.ts#L34) · [Privileged query](../../apps/frontend/src/data/fetchInactiveRecords.ts#L21) · [useLifecycleOperations.ts](../../apps/frontend/src/hooks/useLifecycleOperations.ts#L51) · [planning_writer_service.ts](../../apps/backend/app/services/planning/planning_writer_service.ts#L73) · [projection.ts](../../packages/shared/src/domain/lifecycle/projection.ts#L36) · [sendPlanningIntent](../../apps/frontend/src/store/slices/planningSessionSlice.ts#L138) · [Planning transport](../../apps/frontend/src/data/planning/planningTransport.ts#L41) · [Planning route](../../apps/backend/start/routes/planning.ts#L15) · [Mutation controller](../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../apps/backend/app/services/planning_service.ts#L233) · [Company write authority](../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../apps/frontend/src/data/planning/planningCache.ts#L465) · [archive_recovery.spec.ts](../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L470)
