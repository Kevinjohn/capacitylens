# US-PRI-01 — Show private names according to role

As a company Owner, I want private client and project names visible only to Owners so that confidential identities are protected.

**Status:** Current
**Access:** Active planning readers see the projection for their effective role. Archived views use the separate permissions described below.
**Entry:** Client and Project lists, selectors, schedule, search, forms and archived views
**Documentation:** [Privacy](../../docs/security/privacy.md)
**Source:** [state_projection.ts](../../../apps/backend/app/services/planning/state_projection.ts); [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- An Owner's projected company data includes both real name and code name. The Clients and Projects pages show the real name. Clients sorts by the name it shows. Projects sorts by the server’s projected ordering name for the client and project. For an Owner this can be the stored code name even while the row shows the real name. Admin, Editor and Viewer receive the quoted code name in place of the real name, with the raw code-name field withheld.
- The browser offers the archived section to Owner, Admin and Editor via `planning:write`. The server projects every archive row for the caller's role: Owners receive real private names and resource job titles; Admins receive quoted private names and resource job titles; Editors receive quoted private names and identity-only resource rows. See [Archived records](../REFERENCE.md#archived-records) for archive access and recovery.

## User flow

```mermaid
flowchart TD
  open["Read a private client or project"] --> role{"Effective role?"}
  role -->|Owner| owner["See the real name in lists and both fields where shown"]
  role -->|Other role| safe["See the quoted replacement name"]
  open --> archived["Open the archived section if authorised"]
  archived -->|Owner or Admin| full["See role-appropriate archived rows and resource job titles"]
  archived -->|Editor| identity["See recovery labels and available parent labels"]
```

## Code flow

```mermaid
flowchart TD
  active["PlanningController.show calls readPlanning with live effective access"] -->|Current revision| metadata["Return metadata without row data"]
  active -->|Full snapshot| project["projectStateForReader scopes rows and applies projectForReader"]
  receipt["buildWrittenProjectionChanges or buildLifecycleProjectionChanges projects mutation receipt rows for the writer’s role"] --> display
  project -->|Owner| owner["Preserve real name and codeName"]
  project -->|Other role| safe["Keep isPrivate and substitute the quoted name; withhold raw codeName"]
  owner --> display["Browser consumes planning rows"]
  safe --> display
  recovery["useArchiveRecovery requests the sensitive planning archive route"] --> access["PlanningArchiveController.show invokes readArchiveRecovery"]
  access -->|Live planning:write| labels["archiveRecovery builds role-projected rows and role-safe parent labels"]
  access -->|Refused| error["Return archive recovery error"]
  labels --> identities["ArchiveRecoverySection shows the role-projected archive rows"]
```

See [Review archived records](../settings/US-SET-12-archived-deleted.md#code-flow) for the resulting archive controls and error handling.

**Code references:** [state_projection.ts](../../../apps/backend/app/services/planning/state_projection.ts#L41) · [restricted_fields.ts](../../../apps/backend/app/services/planning/restricted_fields.ts#L73) · [planning_service.ts](../../../apps/backend/app/services/planning_service.ts#L116) · [Receipt projection](../../../apps/backend/app/services/planning/mutation_changes.ts) · [PlanningController.show](../../../apps/backend/app/controllers/planning_controller.ts#L18) · [PlanningArchiveController.show](../../../apps/backend/app/controllers/planning_archive_controller.ts#L18) · [archiveRecovery.ts](../../../packages/shared/src/domain/lifecycle/archiveRecovery.ts#L38) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L299) · [archive_recovery.spec.ts](../../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L296)
