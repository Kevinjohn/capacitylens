# US-PRJ-03 — Archive a project

As an Editor, I want to archive a project so that its work leaves active views while remaining restorable.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Projects screen → project row → Archive {project name}
**Documentation:** [Guide](../../docs/using/projects.md)
**Source:** [ProjectList.tsx](../../../apps/frontend/src/components/projects/ProjectList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- Selecting **Archive {name}** opens **Archive project?** with **Archive** and **Cancel** controls.
- The confirmation says the project will be hidden from the Schedule and can be restored by an Owner, Admin or Editor. After an accepted archive, a separate notice shows how many phases or allocations were newly hidden when applicable.
- Archiving also hides the project’s activities, placeholders and linked bookings, including All projects bookings assigned to it.
- **Cancel** closes the dialog without archiving. **Archive** archives the record.
- The archived record appears in its archived section with a **Restore** control.

## User flow

```mermaid
flowchart TD
  A["Choose Archive on the project row"] --> C["Archive project? confirmation"]
  C -->|Cancel| Close["Close confirmation and keep active row"]
  C -->|Archive| Send["Close confirmation and request archive"]
  Send -->|accepted| Done["Row leaves active list; see hidden phases and allocations notice when applicable"]
  Done --> Read["Find the archived project when the archive read is available"]
  Send -->|refused| Error["See the refusal notice"]
  Send -->|unconfirmed| Unknown["Check whether the row was archived"]
```
