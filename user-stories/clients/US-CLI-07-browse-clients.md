# US-CLI-07 — Browse active clients

As a company member, I want to see the active client list so that I can identify the companies we do work for.

**Status:** Current

**Access:** Viewer, Editor, Admin or Owner. Viewer and View as member can browse. Add, Edit and Archive require planning write access.

**Entry:** Menu → **Clients** (`/clients`).

**Documentation:** [Browse clients](../../docs-src/using/projects.md#browse-clients)

**Source:** [ClientList](../../apps/frontend/src/components/clients/ClientList.tsx#L51)

**Coverage:** [Client list](../../apps/frontend/src/components/clients/ClientList.test.tsx)

## Acceptance criteria

- Rows show each active client’s colour and role-projected name, ordered by the displayed name. The built-in **Internal** client is omitted. Private names use the [effective role’s projection](../privacy/US-PRI-01-role-safe-private-name-display.md).
- Without any ordinary active clients the page shows **No clients yet.** The **Add your first client** shortcut and the heading’s **Add client** action open the same [create form](US-CLI-01-add-client.md) for writers. Browsing changes no client data.
- The list shows 25 clients per page; its page footer (**Showing 1–25 of 64**, **Previous**, page numbers and **Next**) appears only when there are more. Removing or archiving the last row on a page shows the new last page. Above 10 clients a **Search Clients** field filters as you type by name, ignoring case, and returns to the first page. A search without matches shows **Nothing matches** with **Clear search**, which returns focus to the field, distinct from the empty state.

## User flow

```mermaid
flowchart TD
  OPEN["Open Clients"] --> ROWS{"Are any ordinary clients active?"}
  ROWS -->|Yes| BROWSE["Read the client names and colours"]
  ROWS -->|No| EMPTY["See No clients yet."]
  EMPTY -->|Writer chooses Add your first client| CREATE["Open Add client"]
```

## Code flow

The active list uses the role-projected [planning read](../REFERENCE.md#planning-reads-and-writes). [Restore an archived client](US-CLI-06-restore-client.md) owns the separate archive path.

```mermaid
flowchart TD
  ROUTE["Company route renders ClientList"] --> DATA["useActiveScopedData supplies active company rows"]
  DATA --> SORT["ClientList excludes isBuiltinClient and sorts byName"]
  SORT -->|Rows exist| ITEMS["ClientItems renders projected client names and stored colour swatches in EntityRows"]
  SORT -->|Empty| EMPTY["EmptyState shows guidance and evaluates useCanEdit for its create shortcut"]
  EMPTY -->|Writer chooses shortcut| CREATE["useEntityListState.create opens ClientForm"]
```

**Code references:** [Clients route](../../apps/frontend/src/router.tsx#L179) · [ClientItems](../../apps/frontend/src/components/clients/ClientList.tsx#L30) · [ClientList](../../apps/frontend/src/components/clients/ClientList.tsx#L51) · [EmptyState](../../apps/frontend/src/components/common/EmptyState.tsx#L15) · [List controls](../../apps/frontend/src/components/common/crudButtons.tsx)
