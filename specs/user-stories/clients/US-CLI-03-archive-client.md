# US-CLI-03 — Archive a client

As an Editor, I want to archive a client so that its work leaves active views while remaining restorable.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Clients screen → client row → Archive {client name}
**Documentation:** [Clients and projects guide](../../docs/using/projects.md)
**Source:** [ClientList.tsx](../../../apps/frontend/src/components/clients/ClientList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- Selecting **Archive {name}** opens **Archive client?** with **Archive** and **Cancel** controls.
- The dialog explains that descendants are hidden and restorable, and states no count. After **Archive**, a notice reports the hidden projects, phases and allocations when there are any. The activities of those projects and the placeholders bound to them are hidden too.
- **Cancel** closes the dialog without archiving. **Archive** archives the record.
- The archived record appears in its archived section with a **Restore** control.

## User flow

```mermaid
flowchart TD
  A["Choose Archive on the client row"] --> C["Archive client? confirmation"]
  C -->|Cancel| Close["Close confirmation and keep active row"]
  C -->|Archive| Send["Close confirmation and request archive"]
  Send -->|accepted| Done["Row leaves active list; see hidden projects, phases and allocations notice when applicable"]
  Done --> Read["Find the archived client when the archive read is available"]
  Send -->|refused| Error["See the refusal notice"]
  Send -->|unconfirmed| Unknown["Check whether the row was archived"]
```
