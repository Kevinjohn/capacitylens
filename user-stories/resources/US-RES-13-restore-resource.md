# US-RES-13 — Restore an archived resource

As an Editor, I want to restore an archived resource so that it returns to active resource views.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner); only Owner/Admin see full inactive data
**Entry:** Resources screen → archived resource row → Restore
**Documentation:** [Resources guide](../../docs-src/using/resources.md)
**Source:** [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx) · [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived resource has an accessible **Restore** control. The Owner/Admin list disables its Restore controls during the operation. The Editor list is hidden while planning is writing and returns when planning is ready and its archive read supplies rows. A successful restore clears the direct archive. The resource and its eligible work can appear when the resource kind and its dependencies are visible.
- A row hidden only by an archived parent reads **Hidden because {type} {name} is archived.** and offers **View archived parent**, which opens the parent’s archived row; restoring the parent reveals descendants that remain active.

## User flow

```mermaid
flowchart TD
  A["Open archived resources below Resources"] --> B{"Archive state or access"}
  B -->|Direct archive| C["Select Restore"]
  B -->|Hidden only by an archived parent| E["Select View archived parent and restore the parent there"]
  B -->|Editor read failed| LOAD["See the inline error"]
  B -->|privileged read denied with 403| NO["No archive section or error notice"]
  B -->|other privileged read failure| NOTICE["See the error notice"]
  C -->|Acknowledged| D["Resource becomes active wherever its dependencies and kind are visible"]
  C -->|Refused or unconfirmed| G["Notice shows the problem. Check current planning data before retrying"]
  C -->|Company left before dispatch| OUT["No restore starts"]
```

## Code flow

```mermaid
flowchart TD
  ENTRY["ResourceList mounts ArchivedEntitySection"] --> ROLE{"Current company permissions"}
  ROLE -->|Owner, Admin or Editor| ARCHIVE["useArchiveRecovery reads role-projected rows with ready planning context for real identity and planning:write"]
  ROLE -->|Viewer or view-as-member| HIDDEN["No archive recovery controls"]
  ARCHIVE --> ROW{"Eligible archived row in this read?"}
  ARCHIVE -->|Read error| INLINE["ArchiveRecoverySection renders inline alert"]
  ROW -->|Directly archived, Restore clicked| QUEUE["useExclusiveOperation prevents a second restore; useLifecycleOperations.restore queues the change and rows hide when planning leaves ready"]
  QUEUE -->|Company unchanged| SEND["sendPlanningIntent sends resource.restore with endsHistory"]
  QUEUE -->|Company left| OUT["Skip dispatch"]
  ROW -->|Available archived parent link clicked| PARENT["Open parent list at archived row hash"]
  ROW -->|Hidden only by ancestor| ANCESTOR["No Restore on child. Parent link only where an archived parent can be opened"]
  SEND --> SERVER{"mutatePlanning checks planning authorization and revision. transitionLifecycle requires a scoped archived row"}
  SERVER -->|Refused or unconfirmed| ERROR["Show notice"]
  SERVER -->|Valid| WRITE["Clear archivedAt and advance updatedAt on target row. Commit revision and audit with projected receipt"]
  WRITE --> NEXT["acceptReceipt uses the shared receipt fast path or fallback read. On resolution invalidateInactiveReads marks archive queries stale"]
  NEXT --> RESULT["Resource, eligible bookings and time off return when their dependencies are visible."]
```

The archive read checks `planning:write` against the real identity and projects rows by role: Owners and Admins (`members:manage`) also receive each resource's job title (`detail`), while Editors receive identity fields only. An already active row is a server `E_NO_CHANGE`. `endsHistory` omits the history id. The list renders resource groups from the returned group field. A placeholder hidden by its archived project offers the available parent link. A directly archived placeholder can also be restored while still hidden by that project. The restored kind must still be enabled to appear in the active roster or Schedule. See [Archived records](../REFERENCE.md#archived-records) for the archive read and [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for write and refresh outcomes.

**Code references:** [queryClient.ts:266](../../apps/frontend/src/api/queryClient.ts#L266) · [ResourceList.tsx](../../apps/frontend/src/components/resources/ResourceList.tsx#L16) · [Archive section](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L186) · [Archive recovery read](../../apps/backend/app/services/planning_service.ts#L220) · [Archive recovery projection](../../packages/shared/src/domain/lifecycle/archiveRecovery.ts#L31) · [Archive query](../../apps/frontend/src/hooks/useArchiveRecovery.ts#L34) · [useLifecycleOperations.ts](../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53) · [planning_writer_service.ts](../../apps/backend/app/services/planning/planning_writer_service.ts#L73) · [projection.ts](../../packages/shared/src/domain/lifecycle/projection.ts#L36) · [sendPlanningIntent](../../apps/frontend/src/store/slices/planningSessionSlice.ts#L138) · [Planning transport](../../apps/frontend/src/data/planning/planningTransport.ts#L41) · [Archive route](../../apps/backend/start/routes/planning.ts#L15) · [Planning mutation route](../../apps/backend/start/routes/planning.ts#L16) · [Mutation controller](../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../apps/backend/app/services/planning_service.ts#L233) · [Company write authority](../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../apps/frontend/src/data/planning/planningCache.ts#L480) · [archive_recovery.spec.ts](../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L470)
