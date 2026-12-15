# US-ALL-10 — Add an optional task to an allocation

As an Editor, I want to add a short task description so that an allocation can carry context without replacing its activity.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Schedule (`/`) → Work mode → New allocation or Edit allocation → Task when the company setting is on
**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)
**Source:** [AllocationScheduleFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx), [AllocationTargetFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationTargetFields.tsx)

## Acceptance criteria

| Field | Control    | Required/default/conditions                                                                                                                                                                                                                                                       |
| ----- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task  | Text input | Optional single-line field up to 100 characters after normalization. Blank on create, current value prefilled on edit. Clearing and saving removes Task. It is shown only when the company enables Show task field in schedule. Hidden task text is kept when the setting is off. |

The work list also shows a saved Task when this setting is on. See [Open a read-only person schedule](../scheduler/US-SCH-20-person-schedule-drawer.md).

## User flow

```mermaid
flowchart TD
  Form["Open the allocation form"] --> Flag{"Show task field in schedule enabled?"}
  Flag -->|no| Hidden["Task is hidden and an existing value is kept"]
  Flag -->|yes| Field["Enter or clear Task"]
  Field -->|Cancel| Closed["Discard unsent changes"]
  Field -->|Save with invalid value| Error["Correct Task"]
  Field -->|Save with valid value| Result["Use the allocation Save flow"]
  Result -->|saved| Popover["Read Task in the popover or hear it in the bar's accessible name"]
```

## Code flow

```mermaid
flowchart TD
  Form["initAllocationForm seeds a blank create Task or saved edit value"] --> Flag{"AllocationScheduleFields sees showTaskFieldInSchedule?"}
  Flag -->|enabled| Text["Task input may be entered or cleared"]
  Flag -->|disabled| Retain["Input absent; draft retains saved value"]
  Text --> Parse["parseAllocationIntentDraft → parseOptionalTask"]
  Retain --> Parse
  Parse -->|invalid| Field["Task field error"]
  Parse -->|valid| Diff["Draft carries normalized Task text or null for an empty value"]
  Diff -->|unchanged edit| Close["Close without dispatch"]
  Diff -->|create or changed edit| Commit["Scoped planning mutation authorizes and validates before persistence"]
  Commit -->|accepted receipt| Display["AllocationBar includes Task in its accessible name and popover when enabled; PersonScheduleEntry shows it in the read-only work list"]
  Commit -->|refused| Error["Form error; stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Canonical read lets the user check the value without replay"]
```

Save follows the [create](US-ALL-01-create.md) or [edit](US-ALL-02-edit.md) validation and placement path. Cancel discards the unsent Task change.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [AllocationScheduleFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx#L46)
- [allocationDialogDraft.ts](../../../apps/frontend/src/components/scheduler/allocationDialogDraft.ts#L145)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L80)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L91)
- [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L186)
- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L82)
- [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx#L466)
- [AllocationDialog.activity-and-task.test.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.activity-and-task.test.tsx#L259)
