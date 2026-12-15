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

## Code flow

```mermaid
flowchart TD
  PAGE["DisciplineRoute enables page. DisciplineList DeleteButton opens ConfirmDialog"] --> CHOICE{"Confirmation action"}
  CHOICE -->|Cancel before confirmation| CLOSE["Dismiss dialog"]
  CHOICE -->|Delete| SEND["ConfirmRemoveDialog → deleteDiscipline → sendPlanningIntent catalogue.delete"]
  SEND -->|Local write guard or row missing| CLOSE
  SEND -->|Dispatched| SERVER{"mutatePlanning checks planning authorization, expectedUpdatedAt and scoped discipline"}
  SERVER -->|refused or unconfirmed| ERROR["Show notice. Return the open confirmation to idle"]
  ERROR -->|Retry| SEND
  ERROR -->|Cancel or Escape| CLOSE
  SERVER -->|Accepted| DELETE["deleteRows clears disciplineId and bumps updatedAt on linked resources, then hard-deletes discipline"]
  DELETE --> COMMIT["Commit revision and audit. acceptReceipt updates planning and ConfirmRemoveDialog closes"]
  COMMIT --> LIST["Resource rows regroup using active discipline data"]
```

Owner, Admin and Editor can write planning data. Viewer and view-as-member lack write authority. The route uses Use disciplines. The dialog blocks dismissal while the delete is pending. A settled failure restores Cancel and Escape. A missing locally owned discipline can short-circuit deletion and close the confirmation.

**Code references:** [DisciplineList.tsx](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx#L18) · [DisciplineForm.tsx](../../../apps/frontend/src/components/disciplines/DisciplineForm.tsx#L44) · [router.tsx](../../../apps/frontend/src/router.tsx#L106) · [ConfirmRemoveDialog.tsx](../../../apps/frontend/src/components/common/ConfirmRemoveDialog.tsx#L22) · [dialogs.tsx](../../../apps/frontend/src/components/common/dialogs.tsx#L225) · [typedPlanningActions.ts](../../../apps/frontend/src/store/typedPlanningActions.ts#L151) · [planning_writer_service.ts](../../../apps/backend/app/services/planning/planning_writer_service.ts#L124) · [planning_service.ts](../../../apps/backend/app/services/planning_service.ts#L160) · [sendPlanningIntent](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L154) · [Planning transport](../../../apps/frontend/src/data/planning/planningTransport.ts#L41) · [Planning route](../../../apps/backend/start/routes/planning.ts#L16) · [Mutation controller](../../../apps/backend/app/controllers/planning_mutations_controller.ts#L19) · [Company write authority](../../../apps/backend/app/services/planning/planning_access_service.ts#L34) · [Receipt and refresh](../../../apps/frontend/src/data/planning/planningCache.ts#L477)
