# US-ACT-03 — Edit an activity

As an Editor, I want to edit an activity name, kind or project so that its catalogue and schedule details stay current.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Activities screen → activity row → Edit
**Documentation:** [Guide](../../docs/using/activities.md)
**Source:** [ActivityList.tsx](../../../apps/frontend/src/components/activities/ActivityList.tsx) · [ActivityForm.tsx](../../../apps/frontend/src/components/activities/ActivityForm.tsx)

## Acceptance criteria

- After a successful kind change from a selected group, Activities shows the new group. **All** stays selected when editing from **All**.

| Field   | Control          | Required/default/conditions                                                                                                                                                                                                                                                |
| ------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name    | Text field       | Required; current value prefilled; at least 2 letters or digits; up to 100 characters after normalization                                                                                                                                                                  |
| Kind    | Segmented choice | Current kind prefilled; options in order: Internal, All projects, Project-specific                                                                                                                                                                                         |
| Project | Picker           | Shown and required for Project-specific. Prefills the current project. Lists active projects as **Client / Project** when the client resolves. The supplied archived or missing current reference appears as a disabled fallback. Changing to another kind clears Project. |

- **Save** and the editors are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- Switching away from All projects clears explicit project attribution on linked allocations. A change that would violate a linked placeholder’s project binding is refused.

## User flow

```mermaid
flowchart TD
  Open["Open Edit activity"] --> Form["Change the permitted fields"]
  Form -->|Footer Cancel| Close["Dismiss the form; a dispatched save may finish"]
  Form -->|Escape or outside| Dirty{"Form dirty?"}
  Dirty -->|yes| Warn["See unsaved-changes warning and keep the form open"]
  Dirty -->|no| Close
  Form -->|Save| Save["Check inputs and opening values"]
  Save -->|invalid| Field["Read the field error and keep the draft"]
  Save -->|stale| Reopen["Reopen the form to edit current values"]
  Save -->|unchanged| Same["Close with saved values unchanged"]
  Save -->|accepted| Done["See the projected update"]
  Save -->|refused| Error["See the error and keep the draft"]
  Save -->|unconfirmed| Unknown["Check whether the change saved before trying again"]
```
