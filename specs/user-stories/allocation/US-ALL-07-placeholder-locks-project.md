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
