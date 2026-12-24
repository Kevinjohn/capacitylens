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
