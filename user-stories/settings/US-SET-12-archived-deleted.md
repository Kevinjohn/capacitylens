# US-SET-12 — Review archived records

As a company Editor, I want to find archived records on their owning pages so that I can see what can be restored and what depends on a parent.

**Status:** Current
**Access:** The browser offers the privileged section to readers with an effective members:manage grant and the recovery section to Editors with planning:write. Viewers and View as member have neither browser section. Both server reads require current company access.
**Entry:** Archived sections on Resources, Clients, Projects and Activities
**Documentation:** [Settings](../../docs-src/using/settings.md)
**Source:** [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx); [useInactiveCompanyData.ts](../../apps/frontend/src/hooks/useInactiveCompanyData.ts)

## Acceptance criteria

- An archived row can show **Restore**, even when an archived parent would still hide the restored row. An otherwise active row hidden by a parent shows that reason and a link when available, with restoration offered on the parent.
- The privileged section disappears on a 403; other privileged read failures show a notice. The Editor recovery read shows errors inline.
- Follow the owning story for an action. Client, Project and Resource archive and restore use the lifecycle commands. [Activities archive](../activities/US-ACT-04-delete-activity-cascade.md) uses the Activities list action with Undo. Individual [resource anonymisation](../resources/US-RES-16-anonymise-resource.md) is a separate authorised archived-resource action. [Anonymise all people](US-SET-26-anonymise-all-people.md) is the separate company-wide action in Settings.

## User flow

```mermaid
flowchart TD
  open["Open the relevant Resource or catalogue page"] --> archived{"Archived section available?"}
  archived -->|No eligible rows or privileged view refused| hidden["Section is absent"]
  archived -->|Read failed| error["See an inline recovery error or a notice"]
  archived -->|Rows available| row["Read the archived row or parent warning"]
  row -->|Archived row| restore["Restore if offered"]
  row -->|Hidden by archived parent| parent["Follow parent link if shown"]
  row -->|Authorised archived resource action| anonymise["Review individual anonymisation"]
```

## Code flow

```mermaid
flowchart TD
  entry["ArchivedEntitySection reads the resolved permissions"] -->|members:manage| full["PrivilegedArchivedEntitySection uses useInactiveCompanyData"]
  entry -->|planning:write without members:manage| recovery["ArchiveRecoverySection uses useArchiveRecovery"]
  entry -->|Neither| absent["Omit archived section"]
  full --> state["CompanyStateController checks the effective stored role capability via mayReadInactive"]
  state -->|403| absent
  state -->|Other read error| notice["Show notice"]
  recovery -->|Read failed| inline["Show inline alert"]
  state -->|Projected inactive rows| rows["ArchivedList renders rows for this entity"]
  recovery -->|Recovery identities and parent labels| rows
  rows -->|Row archived directly| restore["Offer Restore and hand off to useLifecycleOperations"]
  rows -->|Active row hidden by parent| parent["Show parent reason and link where rendered"]
  rows -->|Eligible archived resource and resources:anonymise| action["Open the individual resource anonymisation confirmation"]
```

See [Archived records](../REFERENCE.md#archived-records) for the two server reads, restoration and query updates. [Restore an archived activity](../activities/US-ACT-05-restore-activity.md#code-flow) traces the restore handoff. [Anonymise an archived resource](../resources/US-RES-16-anonymise-resource.md#code-flow) traces the separate resource action.

**Code references:** [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L165) · [useInactiveCompanyData.ts](../../apps/frontend/src/hooks/useInactiveCompanyData.ts#L18) · [useArchiveRecovery.ts](../../apps/frontend/src/hooks/useArchiveRecovery.ts#L13) · [company_state_controller.ts](../../apps/backend/app/controllers/company_state_controller.ts#L31) · [planning_archive_controller.ts](../../apps/backend/app/controllers/planning_archive_controller.ts#L8) · [useLifecycleOperations.ts](../../apps/frontend/src/hooks/useLifecycleOperations.ts#L51) · [ActivityList.tsx](../../apps/frontend/src/components/activities/ActivityList.tsx#L204) · [archive_recovery.spec.ts](../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L417)
