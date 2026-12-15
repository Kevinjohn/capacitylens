# US-RES-09 — A resource's colour comes from its discipline

As a company member, I want resource colour cues to reflect discipline grouping so that I can scan the roster and Schedule.

**Status:** Current
**Access:** Viewer, Editor, Admin or Owner
**Entry:** Resources or Schedule → resource row. Discipline colour editing is a separate action.
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [useResourceListModel.ts](../../../apps/frontend/src/components/resources/useResourceListModel.ts) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts)

## Acceptance criteria

- Add/Edit resource has no Colour control.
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

## Code flow

```mermaid
flowchart TD
  DATA["Active scoped data supplies disciplines and resources"] --> ROSTER["ResourceList receives useResourceListModel"]
  ROSTER --> RESOLVE{"resolveSwatchColor with Use disciplines enabled?"}
  RESOLVE -->|Assigned coloured discipline| DISCIPLINE["Use discipline colour"]
  RESOLVE -->|Unassigned person| GREY["Use neutral grey"]
  RESOLVE -->|Disabled, unresolved colour or unassigned placeholder| STORED["Use saved resource colour"]
  ROSTER --> EXTERNAL["ExternalResourceSection always uses neutral grey"]
  DATA --> SCHEDULE["buildResourceGroups forms discipline, fallback and external Schedule bands"]
  SCHEDULE --> AVATAR["ResourceIdentity uses band colour or saved fallback. Unassigned placeholder keeps its own colour"]
  EDIT["DisciplineForm offers preset colour. See US-DIS-02 for its write path"] -.-> DATA
  FORM["ResourceFields and ExternalFormFields have no colour control"]
```

Company readers see these cues. The discipline edit is available to Owner, Admin and Editor with Use disciplines enabled. The typed resource write contract still has a `color` field. Schedule’s fallback groups depend on discipline setting and engagement and the roster’s swatch resolves its own fallback.

**Code references:** [ResourceList.tsx](../../../apps/frontend/src/components/resources/ResourceList.tsx#L22) · [useResourceListModel.ts](../../../apps/frontend/src/components/resources/useResourceListModel.ts#L64) · [ExternalResourceSection.tsx](../../../apps/frontend/src/components/resources/ExternalResourceSection.tsx#L68) · [schedulerModel.ts](../../../apps/frontend/src/components/scheduler/schedulerModel.ts#L132) · [selectors.ts](../../../apps/frontend/src/store/selectors.ts#L147) · [SchedulerGridRow.tsx](../../../apps/frontend/src/components/scheduler/SchedulerGridRow.tsx#L61) · [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx#L58) · [ExternalForm.tsx](../../../apps/frontend/src/components/external/ExternalForm.tsx#L25) · [resource.ts](../../../apps/backend/app/validators/planning/resource.ts#L26) · [DisciplineList.tsx](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx#L18) · [DisciplineForm.tsx](../../../apps/frontend/src/components/disciplines/DisciplineForm.tsx#L44) · [router.tsx](../../../apps/frontend/src/router.tsx#L106) · [useResourceListModel.test.tsx](../../../apps/frontend/src/components/resources/useResourceListModel.test.tsx#L30)
