# US-RES-04 — Archive a resource

As an Editor, I want to archive a resource so that it leaves active views while its work remains retained.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → resource row → Archive {resource name}
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx)

## Acceptance criteria

- Selecting **Archive {name}** opens **Archive resource?** with **Archive** and **Cancel** controls.
- The dialog reads **Archive "{name}"? They will be hidden from the schedule.** and notes that Editors, Admins and Owners can restore them and only Owners and Admins can anonymise them. It shows no count of affected records.
- After confirmation, the resource leaves its active section and the Schedule. Its allocations and time off remain available for recovery.
- **Cancel** closes the dialog without archiving. **Archive** queues the change and closes the confirmation immediately. If the company has changed before dispatch, the queued action is skipped.
- The archived record appears in its archived section with a **Restore** control.

## User flow

```mermaid
flowchart TD
  A["Resources screen"] --> B["Archive resource row"] --> C["Archive resource? confirmation"]
  C -->|Cancel| A
  C -->|Archive| QUEUE["Confirmation closes while the request queues"]
  QUEUE -->|Acknowledged| D["Resource leaves active views and becomes available under its archived section"]
  QUEUE -->|Refused or unconfirmed| F["Notice shows the problem. Check the current planning data before retrying"]
  QUEUE -->|Company left before dispatch| OUT["No archive starts"]
```
