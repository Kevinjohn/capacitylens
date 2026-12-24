# US-DIS-03 — Delete a discipline (resources ungrouped, not deleted)

As an Editor, I want to remove a discipline so that its resources become ungrouped without being deleted.

**Status:** Current
**Access:** Editor, Admin or Owner. **Use disciplines** must be enabled to reach the page.
**Entry:** Disciplines screen → discipline row → Delete {discipline name}
**Documentation:** [Guide](../../docs/using/disciplines.md)
**Source:** [DisciplineList.tsx](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx) · [ConfirmDialog.tsx](../../../apps/frontend/src/components/common/dialogs.tsx)

## Acceptance criteria

- Selecting **Delete {discipline}** opens **Delete discipline?** with **Delete** and **Cancel** controls and states resources will be ungrouped, not deleted.
- **Cancel** leaves the discipline intact. **Delete** permanently removes the discipline and clears its resource grouping (bumping detached resources' `updatedAt`); the resources remain.
- While the request is pending, the dialog blocks another Delete, Cancel and Escape. If the request fails or its outcome is uncertain, the dialog stays open. Use **Delete** to retry when appropriate, or **Cancel** or Escape to dismiss.

## User flow

```mermaid
flowchart TD
  A["Choose Delete on a discipline row"] --> Confirm["Review Delete discipline? confirmation"]
  Confirm -->|Cancel| Close["Close and keep the discipline"]
  Confirm -->|Delete| Try["Wait for deletion"]
  Try -->|accepted| Done["Discipline is removed; resources remain ungrouped"]
  Try -->|refused| Error["Read the error; prompt stays open for retry"]
  Try -->|unconfirmed| Unknown["Check whether the discipline still exists before retrying"]
  Error -->|retry| Try
  Error -->|Cancel or Escape| Close
  Unknown -->|retry if needed| Try
  Unknown -->|Cancel or Escape| Close
```
