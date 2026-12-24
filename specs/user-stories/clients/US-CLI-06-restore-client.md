# US-CLI-06 — Restore an archived client

As an Editor, I want to restore an archived client so that its active work returns to the catalogue and schedule.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Clients screen → Archived → Restore
**Documentation:** [Clients and projects guide](../../docs/using/projects.md)
**Source:** [ClientList.tsx](../../../apps/frontend/src/components/clients/ClientList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- A directly archived client has **Restore** (accessible name **Restore {name}**). All three writer roles use the same archive list. Restore is unavailable while an operation is pending. The archive query hides its rows while planning is writing, then shows applicable rows again when the planning context is ready. A read failure is shown inline. Selecting **Restore** clears the archive status. The client returns to active views when its dependencies are active.
- Clients have no parent record. When a client is the first archived ancestor of a project or activity, the archived list shows **Hidden because Client {name} is archived.** and **View archived parent**, which links to the client’s archived row. Restoring the client reveals otherwise eligible descendants.
- Above 10 archived clients, **Search Archived clients** filters by name; results page 25 rows at a time. No matches show **Nothing matches** with **Clear search**.

Selecting **Restore** on a directly archived row queues the write immediately. Archive results carry no row timestamp, so a restore from the archive list sends no `expectedUpdatedAt` when the row is absent from the active slice. The server verifies company scope and current archive status.

## User flow

```mermaid
flowchart TD
  A["Select Archived on Clients"] --> Load{"Archive data available?"}
  Load -->|Read failed| Inline["See inline error"]
  Load -->|No rows or not ready| Hide["No archive rows appear"]
  Load -->|yes| List["Inspect archived rows"]
  List -->|More than 10 rows| Search["Search archived client names and move through pages of 25"]
  Search -->|No matches| NOMATCH["See Nothing matches; Clear search restores the list"]
  Search -->|Directly archived row| Try
  List -->|directly archived, choose Restore| Try["Request restore directly from the row"]
  Try -->|accepted| Done["Record can return to active views when its dependencies are active"]
  Try -->|company changed before dispatch| Skip["Restore does not start"]
  Try -->|refused| Refusal["See the outcome of the shared write flow"]
  Try -->|unconfirmed| Unknown["Check whether Restore took effect"]
```
