# US-CLI-04 — The built-in "Internal" client

As an Editor, I want Internal work to have a built-in client grouping so that project-less work can be filtered alongside Internal projects.

**Status:** Current
**Access:** Editors and above manage projects and activities; all roles can view and filter Internal work
**Entry:** Projects screen → Client picker; Activities screen → Internal kind; Schedule → Filter by client
**Documentation:** [Clients and projects guide](../../docs/using/projects.md)
**Source:** [ClientList.tsx](../../../apps/frontend/src/components/clients/ClientList.tsx) · [ProjectForm.tsx](../../../apps/frontend/src/components/projects/ProjectForm.tsx) · [ActivityForm.tsx](../../../apps/frontend/src/components/activities/ActivityForm.tsx)

## Acceptance criteria

- The built-in **Internal** client is absent from Clients management. The planning API refuses to update, archive or restore it.
- **Client** in Add/Edit project includes Internal; the Schedule **Filter by client** includes Internal.
- Choosing the **Internal** activity kind hides the Project picker and saves a projectless activity. The Schedule filter for **Internal** matches work on an Internal project and projectless allocations with a known activity, including unattributed All projects work.

## User flow

```mermaid
flowchart TD
  A["Clients management list"] --> B["Internal is not listed"]
  C["Add project"] --> D["Choose Internal in Client"]
  E["Add activity"] --> F["Choose Internal kind"] --> G["Save project-less activity"]
  H["Schedule"] --> I["Filter by client: Internal"]
```
