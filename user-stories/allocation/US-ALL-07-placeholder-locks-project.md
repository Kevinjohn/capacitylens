# US-ALL-07 — Placeholder assignee locks the project

As an Editor, I want a placeholder’s bound project and activities to stay selected so that placeholder work remains with its planned project.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`)

**Documentation:** [schedule-work.md](../../docs-src/using/schedule-work.md)

**Source:** [AllocationDialog.tsx](../../apps/frontend/src/components/scheduler/AllocationDialog.tsx)

## Acceptance criteria

| Field    | Control | Required/default/conditions                                                                                             |
| -------- | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| Project  | Select  | Locked for a bound placeholder. Unbound placeholders offer the ordinary Project picker, and can save unattributed work. |
| Activity | Select  | Required. For a bound placeholder this lists activities for its project and All projects activities.                    |

## User flow

```mermaid
flowchart TD
  A["Start an allocation for a placeholder"] --> Kind{"Placeholder has a bound project?"}
  Kind -->|yes| Locked["Project is fixed; choose a compatible activity"]
  Kind -->|no| Ordinary["Use ordinary selectors for unattributed work"]
  Locked -->|Save| Check{"Activity and placement valid?"}
  Ordinary -->|Save| Check
  Locked -->|Cancel| Close["Discard unsent draft"]
  Ordinary -->|Cancel| Close
  Check -->|no| Error["Correct the marked field"]
  Check -->|yes| Save["Submit booking"]
```

## Code flow

```mermaid
flowchart TD
  Form["useAllocationDialogState derives options and effective project"] -->|bound placeholder| Lock["AllocationTargetFields limits Project to the bound project"]
  Form -->|unbound placeholder| Open["Project uses ordinary options"]
  Lock --> Match["Project-specific activity or attributed All projects activity"]
  Open --> Unattributed["Choose unattributed Internal or All projects work"]
  Unattributed --> Check
  Match --> Check["parseAllocationIntentDraft → validateAllocationAssignment"]
  Check -->|project mismatch or unbound with attributed project| Field["Activity error; no request"]
  Check -->|valid changed draft| Commit["commit checks live write access and revision; writeEntity independently checks assertAllocationRefs"]
  Commit -->|committed receipt| Saved["Reconcile projection and close form"]
  Commit -->|refused| Error["Form error, stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Fetch canonical state with fresh history context"]
```

An unbound placeholder can save projectless work. The form still displays **Placeholder — locked to its bound project.** for it. This copy does not impose a project lock. Save requires an editable, current draft. Cancel and an unchanged edit close without dispatch.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [allocationDialogSelection.ts](../../apps/frontend/src/components/scheduler/allocationDialogSelection.ts#L225)
- [useAllocationDialogState.ts](../../apps/frontend/src/components/scheduler/useAllocationDialogState.ts#L284)
- [AllocationTargetFields.tsx](../../apps/frontend/src/components/scheduler/AllocationTargetFields.tsx#L26)
- [allocationDialogSelection.ts](../../apps/frontend/src/components/scheduler/allocationDialogSelection.ts#L28)
- [allocationSubmit.ts](../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L43)
- [refs.ts](../../packages/shared/src/domain/assertions/refs.ts#L374)
- [integrity.ts](../../packages/shared/src/lib/integrity.ts#L126)
- [AllocationDialog.create.test.tsx](../../apps/frontend/src/components/scheduler/AllocationDialog.create.test.tsx#L320)
