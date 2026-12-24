# US-PRJ-04 — Manage phases inside a project

As an Editor, I want to manage project phases so that activities can be associated with project stages.

**Status:** Hidden — phase controls are absent from the current project form; phase records remain in the data.
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Projects screen → No current control (hidden)
**Documentation:** [Guide](../../docs/using/projects.md)
**Source:** [ProjectList.tsx](../../../apps/frontend/src/components/projects/ProjectList.tsx) · [ProjectForm.tsx](../../../apps/frontend/src/components/projects/ProjectForm.tsx)

## Acceptance criteria

The following are the retained intended controls, unavailable in the current UI.

| Field      | Control    | Required/default/conditions                                    |
| ---------- | ---------- | -------------------------------------------------------------- |
| Phase name | Text input | A name for each new phase; scoped to the project being edited. |

- Add, rename or remove phases within the Project edit dialog, then Save the project.
- A new phase belongs to its project and is intended for attribution through that project’s activities. Allocation activity options can already show retained phase labels to distinguish duplicate names.
- Removing a phase leaves its activities in place without a phase.

## User flow

**Unavailable today:** The intended flow cannot be performed because the Project form has no phase controls. The planning API still creates, updates and deletes phases for roles that can edit planning, and refuses an unchanged update.

```mermaid
flowchart TD
  A["Projects screen"] --> B["Edit project"] --> C["Intended: add, rename or remove phase"]
  C --> D["Unavailable: no phase controls in current form"]
```
