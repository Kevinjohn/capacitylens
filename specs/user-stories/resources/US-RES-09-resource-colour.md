# US-RES-09 — A resource's colour comes from its discipline

As a company member, I want resource colour cues to reflect discipline grouping so that I can scan the roster and Schedule.

**Status:** Current
**Access:** Viewer, Editor, Admin or Owner
**Entry:** Resources or Schedule → resource row. Discipline colour editing is a separate action.
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [useResourceListModel.ts](../../../apps/frontend/src/components/resources/useResourceListModel.ts) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts)

## Acceptance criteria

- Add/Edit resource has no Colour control. The planning API still accepts a resource colour.
- The roster uses the assigned discipline’s colour when it resolves. With disciplines enabled, a person with no discipline ID uses neutral grey. A saved colour is used when an ID is unresolved, a person’s disciplines are disabled or an unassigned placeholder has no discipline colour. The External roster uses neutral grey.

- Schedule uses the rendered band colour when present and the stored colour as fallback. An unassigned placeholder uses its stored colour. See [Edit a discipline](../disciplines/US-DIS-02-edit-discipline.md) for changing the preset.

## User flow

```mermaid
flowchart TD
  OPEN["Open Resources or Schedule"] --> CUE{"Inspect a resource cue"}
  CUE -->|Resolved discipline| DISCIPLINE["Resource follows its discipline colour"]
  CUE -->|Fallback band or roster swatch| FALLBACK["Colour follows that view’s fallback"]
  CUE -->|Change a preset as an editor| CHANGE["Use Edit discipline on the Disciplines page"]
```
