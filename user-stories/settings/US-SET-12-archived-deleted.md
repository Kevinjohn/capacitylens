# US-SET-12 — Review archived records

As a company Editor, I want to find archived records on their owning pages so that I can see what can be restored and what depends on a parent.

**Status:** Current
**Access:** Owner, Admin and Editor with a resolved real-member `planning:write` projection; Viewers and View as member have no browser section. The query also waits for the selected company’s planning phase to be ready and requires the same active actor and effective actor. The server independently checks live `planning:write`; only Owners and Admins (`members:manage`) receive resource job titles.
**Entry:** The separate Archived section on Resources, Clients, Projects or Activities
**Documentation:** [Settings](../../docs-src/using/settings.md)
**Source:** [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx); [useArchiveRecovery.ts](../../apps/frontend/src/hooks/useArchiveRecovery.ts)

## Acceptance criteria

- An archived row can show **Restore**, even when an archived parent would still hide the restored row. An otherwise active row hidden by a parent shows that reason and a link when available, with restoration offered on the parent.
- Each archived list, and each archived resource group, pages 25 rows with its own footer and, above 10 rows, its own **Search** field matching the row name, ignoring case. A search without matches shows **Nothing matches** with **Clear search**.
- Owners and Admins see resource job titles and **Anonymise** on directly archived resources; Editors see identity labels only. Archive read errors show inline.
- While planning is writing or its projection is not ready, the archive query is disabled and the archived rows are absent. When enabled, all three roles use the same read and inline query-error behavior; role differences affect only projected resource details and the separately authorised **Anonymise** action.
- Follow the owning story for an action. Client, Project and Resource archive and restore use the lifecycle commands. [Activities archive](../activities/US-ACT-04-delete-activity-cascade.md) uses the Activities list action with Undo. Individual [resource anonymisation](../resources/US-RES-16-anonymise-resource.md) is a separate authorised archived-resource action. [Anonymise all people](US-SET-26-anonymise-all-people.md) is the separate company-wide action in Settings.

## User flow

```mermaid
flowchart TD
  open["Open the relevant Resource or catalogue page"] --> archived{"Archived section available?"}
  archived -->|No eligible rows| hidden["Section is absent"]
  archived -->|Read failed| error["See an inline recovery error"]
  archived -->|Rows available| row["Read the archived row or parent warning"]
  row -->|Archived row| restore["Restore if offered"]
  row -->|Hidden by archived parent| parent["Follow parent link if shown"]
  row -->|Authorised archived resource action| anonymise["Review individual anonymisation"]
```

## Code flow

```mermaid
flowchart TD
  entry["ArchivedEntitySection reads the resolved planning:write permission"] -->|planning:write| recovery["ArchiveRecoverySection uses useArchiveRecovery"]
  entry -->|Absent| absent["Omit archived section"]
  recovery --> archive["PlanningArchiveController.show calls readArchiveRecovery and projects by role"]
  archive -->|Read failed| inline["Show inline alert"]
  archive -->|Role-projected rows| rows["ArchivedList renders rows for this entity"]
  rows -->|Row archived directly| restore["Offer Restore and hand off to useLifecycleOperations"]
  rows -->|Active row hidden by parent| parent["Show parent reason and link where rendered"]
  rows -->|Eligible archived resource and resources:anonymise| action["Open the individual resource anonymisation confirmation"]
```

See [Archived records](../REFERENCE.md#archived-records) for the archive read, restoration and query updates. [Restore an archived activity](../activities/US-ACT-05-restore-activity.md#code-flow) traces the restore handoff. [Anonymise an archived resource](../resources/US-RES-16-anonymise-resource.md#code-flow) traces the separate resource action.

**Code references:** [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L198) · [useArchiveRecovery.ts](../../apps/frontend/src/hooks/useArchiveRecovery.ts#L13) · [planning_archive_controller.ts](../../apps/backend/app/controllers/planning_archive_controller.ts#L9) · [archiveRecovery.ts](../../packages/shared/src/domain/lifecycle/archiveRecovery.ts#L31) · [useLifecycleOperations.ts](../../apps/frontend/src/hooks/useLifecycleOperations.ts#L53) · [ActivityList.tsx](../../apps/frontend/src/components/activities/ActivityList.tsx#L220) · [archive_recovery.spec.ts](../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L149)
