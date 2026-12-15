# US-ALL-07 — Placeholder assignee locks the project

As an Editor, I want a placeholder’s bound project and activities to stay selected so that placeholder work remains with its planned project.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`) → Work mode → start New allocation on a placeholder lane, or select a work bar and change Assignee to a placeholder

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx)

## Acceptance criteria

| Field    | Control | Required/default/conditions                                                                                                                                                              |
| -------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project  | Select  | Locked for a bound placeholder. Unbound placeholders offer the ordinary Project picker. A named Project can be selected, but Save rejects any effective named project for this assignee. |
| Activity | Select  | Required. For a bound placeholder this lists activities for its project and All projects activities.                                                                                     |

## User flow

```mermaid
flowchart TD
  A["Start on a placeholder lane or select one as Assignee in an edit"] --> Kind{"Placeholder has a bound project?"}
  Kind -->|yes| Locked["Project is fixed; choose a compatible activity"]
  Kind -->|no| Ordinary["Use ordinary selectors; choose unattributed work to save"]
  Ordinary -->|named project and compatible activity selected| Attributed["Save rejects the project assignment"]
  Locked -->|Save| Check{"Activity and placement valid?"}
  Ordinary -->|Save| Check
  Locked -->|Cancel| Close["Discard unsent draft"]
  Ordinary -->|Cancel| Close
  Check -->|no| Error["Read the form error, correct the draft and retry"]
  Check -->|yes| Save["Follow New allocation or Edit allocation Save"]
  Save -->|accepted| Saved["See the saved booking"]
  Save -->|refused| Refused["See the error and keep the draft"]
  Save -->|unconfirmed| Unknown["Check if the booking saved before retrying"]
```

## Code flow

```mermaid
flowchart TD
  Form["useAllocationDialogState derives options and effective project"] -->|bound placeholder| Lock["AllocationTargetFields limits Project to the bound project"]
  Form -->|unbound placeholder| Open["Project uses ordinary options"]
  Lock --> Match["Project-specific activity or attributed All projects activity"]
  Open --> Choice["Choose unattributed Internal or All projects work, or pick a named project"]
  Choice --> Check
  Match --> Check["parseAllocationIntentDraft → validateAllocationAssignment"]
  Check -->|project mismatch or unbound with attributed project| Field["Activity error; no request"]
  Check -->|valid unchanged edit| Closed["Close without dispatch"]
  Check -->|valid create or changed edit| Commit["commit checks live write access and revision; writeEntity independently checks assertAllocationRefs"]
  Commit -->|committed receipt| Saved["Reconcile projection and close form"]
  Commit -->|refused| Error["Form error, stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Fetch canonical state with fresh history context"]
```

An unbound placeholder can save projectless work. The form still displays **Placeholder — locked to its bound project.** for it. This copy does not impose a project lock. See the [create](US-ALL-01-create.md) and [edit](US-ALL-02-edit.md) flows for Save and recovery. Save requires an editable draft, and edits require a current opening basis. Cancel and an unchanged edit close without dispatch.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [allocationDialogSelection.ts](../../../apps/frontend/src/components/scheduler/allocationDialogSelection.ts#L225)
- [useAllocationDialogState.ts](../../../apps/frontend/src/components/scheduler/useAllocationDialogState.ts#L284)
- [AllocationTargetFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationTargetFields.tsx#L26)
- [allocationDialogSelection.ts](../../../apps/frontend/src/components/scheduler/allocationDialogSelection.ts#L28)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L43)
- [refs.ts](../../../packages/shared/src/domain/assertions/refs.ts#L374)
- [integrity.ts](../../../packages/shared/src/lib/integrity.ts#L126)
- [AllocationDialog.create.test.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.create.test.tsx#L358)
