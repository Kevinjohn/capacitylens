# US-RES-13 — Restore an archived resource

As an Editor, I want to restore an archived resource so that it returns to active resource views.

**Status:** Current
**Access:** Real Editor, Admin or Owner identity with resolved `planning:write` permission and ready planning context; Viewer and view-as sessions have no archive recovery section
**Entry:** Resources screen → Archived → Restore
**Documentation:** [Resources guide](../../docs/using/resources.md)
**Source:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived resource has an accessible **Restore** control. Restore controls are disabled during the operation. For all three roles the list is hidden while planning is writing and returns when planning is ready and the archive read supplies rows. A successful restore clears the direct archive. The resource and its eligible work can appear when the resource kind and its dependencies are visible.
- A row hidden only by an archived parent reads **Hidden because {type} {name} is archived.** and offers **View archived parent**, which opens the parent’s archived row; restoring the parent reveals descendants that remain active.
- Archived resources appear in non-empty kind and engagement groups. When multiple groups exist, **All** and group tabs filter the view while preserving each group’s search and page. A group with more than 10 rows has a name search and pages 25 rows at a time; no matches show **Nothing matches** with **Clear search**.

Selecting **Restore** on a directly archived row queues the write immediately. Archive results carry no row timestamp, so a restore from the archive list sends no `expectedUpdatedAt` when the row is absent from the active slice. The server verifies company scope and current archive status.

## User flow

```mermaid
flowchart TD
  A["Select Archived on Resources"] --> B{"Real identity, permission and planning context"}
  B -->|Viewer, view-as, unresolved or not ready| NO["No archive section or recovery read"]
  B -->|Editor, Admin or Owner and ready| READ["Load the shared ready-only archive recovery read"]
  READ -->|Query error, including denied or failed response| LOAD["See the inline error"]
  READ -->|Rows returned| ROWS["Inspect non-empty archived resource groups; choose All or a group when multiple exist"]
  ROWS -->|More than 10 rows in a group| SEARCH["Search archived names; move through pages of 25"]
  SEARCH -->|No matches| NOMATCH["See Nothing matches; Clear search returns focus to the field"]
  SEARCH -->|Matching direct archive| C
  ROWS -->|Direct archive| C["Select Restore"]
  ROWS -->|Hidden only by an archived parent| E["Select View archived parent and restore the parent there"]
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
  ARCHIVE --> GROUP{"ArchivedList groups non-empty resources and pages/searches rows per group"}
  GROUP -->|Directly archived, Restore clicked| ROW["Eligible archived resource row"]
  GROUP -->|Hidden only by ancestor| ANCESTOR["Show parent link where an archived parent can be opened"]
  ARCHIVE -->|Read error| INLINE["ArchiveRecoverySection renders inline alert"]
  ROW --> QUEUE["useExclusiveOperation prevents a second restore; useLifecycleOperations.restore queues the change and rows hide when planning leaves ready"]
  QUEUE -->|Company unchanged| SEND["sendPlanningIntent sends resource.restore"]
  QUEUE -->|Company left| OUT["Skip dispatch"]
  GROUP -->|Available archived parent link clicked| PARENT["Open parent list at archived row hash"]
  SEND --> SERVER{"mutatePlanning checks planning authorization. transitionLifecycle compares the row timestamp when supplied and requires a scoped archived row"}
  SERVER -->|Refused or unconfirmed| ERROR["Show notice"]
  SERVER -->|Valid| WRITE["Clear archivedAt and advance updatedAt on target row. Commit revision and audit with projected receipt"]
  WRITE --> NEXT["acceptReceipt uses the shared receipt fast path or fallback read. On resolution invalidateInactiveReads marks archive queries stale"]
  NEXT --> RESULT["Resource, eligible bookings and time off return when their dependencies are visible."]
```

The single archive read requires real-identity `planning:write`, resolved permission, matching company and actor context, and planning phase `ready`; it is not split into Owner/Admin and Editor read paths. Query failures from any write role render the same inline alert. The server projects identity fields to write roles and adds each resource's job title (`detail`) for Owners and Admins (`members:manage`). An already active row is a server `E_NO_CHANGE`. The list renders resource groups from the returned group field. A placeholder hidden by its archived project offers the available parent link. A directly archived placeholder can also be restored while still hidden by that project. The restored kind must still be enabled to appear in the active roster or Schedule. See [Archived records](../REFERENCE.md#archived-records) for the archive read and [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for write and refresh outcomes.

**Code references:** [queryClient.ts:266](../../../apps/frontend/src/api/queryClient.ts#L266) · [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx#L22) · [Archive section](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L311) · [Archive recovery read](../../../apps/backend/app/services/planning_service.ts#L174) · [Archive recovery projection](../../../packages/shared/src/domain/lifecycle/archiveRecovery.ts#L31) · [Archive query](../../../apps/frontend/src/hooks/useArchiveRecovery.ts#L34) · [useLifecycleOperations.ts](../../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53) · [planning_writer_service.ts](../../../apps/backend/app/services/planning/planning_writer_service.ts#L79) · [projection.ts](../../../packages/shared/src/domain/lifecycle/projection.ts#L36) · [sendPlanningIntent](../../../apps/frontend/src/store/slices/planningSessionSlice.ts) · [Planning transport](../../../apps/frontend/src/data/planning/planningTransport.ts#L40) · [Archive route](../../../apps/backend/start/routes/planning.ts#L15) · [Planning mutation route](../../../apps/backend/start/routes/planning.ts#L17) · [Mutation controller](../../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Planning transaction](../../../apps/backend/app/services/planning_service.ts#L190) · [Company write authority](../../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../../apps/frontend/src/data/planning/planningCache.ts#L495) · [archive_recovery.spec.ts](../../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L473)
