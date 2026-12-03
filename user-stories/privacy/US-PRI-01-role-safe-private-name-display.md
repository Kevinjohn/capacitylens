# US-PRI-01 — Show private names according to role

As a company Owner, I want private client and project names visible only to Owners so that confidential identities are protected.

**Status:** Current
**Access:** Active planning readers see the projection for their effective role. Archived views use the separate permissions described below.
**Entry:** Client and Project lists, selectors, schedule, search, forms and archived views
**Documentation:** [Privacy](../../docs-src/security/privacy.md)
**Source:** [state_projection.ts](../../apps/backend/app/services/planning/state_projection.ts); [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- An Owner's projected company data includes both real name and code name. The Clients and Projects pages show the real name. Clients sorts by the name it shows. Projects sorts by the server’s projected ordering name for the client and project. Admin, Editor and Viewer receive the quoted code name in place of the real name, with the raw code-name field withheld.
- The browser offers the privileged archived view to Owner and Admin with the effective members:manage grant. The server checks the effective stored role’s capability and projects the rows for that role. An Editor's recovery view shows only recovery identities and applicable parent labels. Private labels use the same role rule. See [Archived records](../REFERENCE.md#archived-records) for archive access and recovery.

## User flow

```mermaid
flowchart TD
  open["Read a private client or project"] --> role{"Effective role?"}
  role -->|Owner| owner["See the real name in lists and both fields where shown"]
  role -->|Other role| safe["See the quoted replacement name"]
  open --> archived["Open the archived section if authorised"]
  archived -->|Owner or Admin| full["See role-appropriate archived rows"]
  archived -->|Editor| identity["See recovery labels and available parent labels"]
```

## Code flow

```mermaid
flowchart TD
  active["PlanningController.show calls readPlanning with live effective access"] -->|Current revision| metadata["Return metadata without row data"]
  active -->|Full snapshot| project["projectStateForReader scopes rows and applies projectForReader"]
  receipt["PlanningService builds receipt changes from projected active before and after rows"] --> project
  grant["ArchivedEntitySection checks effective members:manage grant"] --> inactive["useInactiveCompanyData requests includeInactive from CompanyStateController.show"]
  inactive -->|Effective stored role passes mayReadInactive| project
  inactive -->|Read refused| denied["Refuse privileged inactive read"]
  project -->|Owner| owner["Preserve real name and codeName"]
  project -->|Other role| safe["Keep isPrivate and substitute the quoted name; withhold raw codeName"]
  owner --> display["Browser consumes planning rows or privileged archived rows"]
  safe --> display
  recovery["useArchiveRecovery requests the sensitive planning archive route"] --> access["PlanningArchiveController.show invokes readArchiveRecovery"]
  access -->|Live planning:write| labels["archiveRecovery builds identity-only rows and role-safe parent labels"]
  access -->|Refused| error["Return archive recovery error"]
  labels --> identities["ArchiveRecoverySection shows the recovery labels"]
```

See [Review archived records](../settings/US-SET-12-archived-deleted.md#code-flow) for the resulting archive controls and error handling.

**Code references:** [state_projection.ts](../../apps/backend/app/services/planning/state_projection.ts#L10) · [restricted_fields.ts](../../apps/backend/app/services/planning/restricted_fields.ts#L73) · [planning_service.ts](../../apps/backend/app/services/planning_service.ts#L137) · [Receipt projection](../../apps/backend/app/services/planning_service.ts#L323) · [company_state_controller.ts](../../apps/backend/app/controllers/company_state_controller.ts#L31) · [planning_archive_controller.ts](../../apps/backend/app/controllers/planning_archive_controller.ts#L8) · [archiveRecovery.ts](../../packages/shared/src/domain/lifecycle/archiveRecovery.ts#L24) · [ArchivedEntitySection.tsx](../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L281) · [archive_recovery.spec.ts](../../apps/backend/tests/functional/planning/archive_recovery.spec.ts#L292)
