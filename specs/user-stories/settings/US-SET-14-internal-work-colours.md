# US-SET-14 — Use neutral internal-work colours

As a company member, I want internal work to use neutral grey so that it uses a consistent colour wherever it appears.

**Status:** Current
**Access:** Owner, Admin, Editor, Viewer
**Entry:** Schedule, Projects and the Project form
**Documentation:** [Schedule and change work](../../docs/using/schedule-work.md)
**Source:** [ProjectList.tsx](../../../apps/frontend/src/components/projects/ProjectList.tsx); [ProjectForm.tsx](../../../apps/frontend/src/components/projects/ProjectForm.tsx); [barColors.ts](../../../apps/frontend/src/lib/barColors.ts); [schedulerRowModel.ts](../../../apps/frontend/src/components/scheduler/schedulerRowModel.ts); [AllocationBar.tsx](../../../apps/frontend/src/components/scheduler/AllocationBar.tsx)

## Acceptance criteria

- Internal activities and bookings whose effective project belongs to the built-in Internal client use neutral grey. There is no internal-work colour control. An All projects allocation with no named attribution can use the resource colour even when the Internal filter includes it. External-party work also uses neutral grey, so a grey bar is not always Internal work. Other bars use the project colour, then the client colour, then the resource colour, then grey.

## User flow

```mermaid
flowchart TD
  projects["View a project belonging to the built-in Internal client"] --> list["Read its neutral grey swatch in Projects"]
  form["Create or edit a project with the built-in Internal client"] --> picker["No project colour picker is shown"]
  schedule["View an Internal activity or effective Internal project in Schedule"] --> bar["Read its neutral grey bar"]
  schedule -->|All projects booking without named attribution| resource["The resource colour may be used"]
```
