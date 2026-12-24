# Story format

A story records one meaningful user action and why it matters. Use actual permission roles,
visible control names and current form fields. Keep implementation contracts in
[decisions.md](../decisions.md), instructions in the guides, and test scripts in the test suite.

Copy only the story example when creating a story; replace its content with source-backed details.
Keep the writing and maintenance guidance in this template, outside individual stories. The example
covers the fields on a create form. Its guide, source and test paths are relative to the story's
area folder. Omit the optional Coverage line when no useful test
link exists. For actions without input fields, use the controls/results alternative below and adapt
the diagram to the actual journey.

## Story example

````markdown
# US-XXX-NN — Action title

As an Editor, I want to create a project so that the team can schedule work against it.

**Status:** Current
**Access:** Editor and above.
**Entry:** Projects → Add project.
**Documentation:** [Clients and projects](../docs/using/projects.md)
**Source:** [Project form](../../apps/frontend/src/components/projects/ProjectForm.tsx)
**Coverage:** [Project creation](../../e2e/projects.db.spec.ts)

## Acceptance criteria

| Field         | Control         | Required/default/conditions                                                                                                                           |
| ------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name          | Text input      | Required, initially blank, at least two letters or digits and at most 100 characters after normalisation.                                             |
| Client        | Client picker   | Required, initially unset. Internal first and other active clients by name.                                                                           |
| Colour        | Preset swatches | Starts at the project palette default (`#da2d92`). Hidden for Internal, which displays in neutral grey.                                               |
| Use code name | Switch          | Owner only, off by default.                                                                                                                           |
| Code name     | Text input      | Visible to Owners when Use code name is on. Required, initially blank, at least two letters or digits and at most 100 characters after normalisation. |

- **Save** submits valid details. The form closes on success and stays open on refusal.
- **Cancel** closes the draft. During submission, **Save** and the form fields are disabled.
  **Cancel** stays available and closes the form without cancelling a request already sent. Escape
  or clicking outside closes a clean draft; a dirty draft stays open and shows a warning.

## User flow

```mermaid
flowchart TD
    A["Open Projects and choose Add project"] --> B["Enter project details"]
    B -->|Cancel or dismiss a clean draft| C["Close the draft"]
    B -->|Escape or click outside a dirty draft| W["Read the warning and keep the draft open"]
    W --> B
    B -->|Save| I["Submit the change"]
    I -->|Cancel while pending| H["Close the form while the request continues"]
    I -->|Reply while open| D{"Save accepted?"}
    D -->|Blocked| J["Keep the draft open"]
    D -->|Correctable refusal| E["Read the error and correct the form"]
    E --> B
    D -->|Outcome unknown| F["Check the project list before trying again"]
    D -->|Accepted| G["Project appears in the list"]
```
````

## Actions without input fields

Replace the field table with a short list of controls and their visible results. Do not create
empty or artificial field rows. For example, the Today action uses:

```markdown
## Acceptance criteria

- **Today** returns the schedule to the start of the current week in the company time zone.
```

Include confirmation controls and relevant cancellation or failure results when they affect the
action. Keep the diagram in these stories; navigation and read-only actions do not imply a save.

## Writing and maintenance rules

- Include every field in the relevant form, including conditional and read-only fields.
  Record required/optional state, defaults, important field limits, available options and dependent
  choices. For dynamic choices, describe their source and filtering rules rather than listing
  transient data. Use the exact UI labels.
- Create and edit are distinct actions. Link an identical shared field list and describe only
  differences; do not make a reader chase several links to discover a form.
- For actions without input fields, use a short list of controls and their visible result.
  Confirmation buttons belong here too. Avoid detailed test scenarios and backend guarantees.
- Use one story for a meaningful outcome rather than one for each click or implementation guard.
  An inseparable set of controls may share a story; independently useful actions deserve their own.
- Keep identifiers and filenames stable. Add the next unused identifier within the area.
  Do not delete a story when its feature disappears: retain its intent and mark its status.
- Use **Current**, **Hidden**, **Removed**, **Demo**, **Operator** or **Planned**.
  Explain why a feature is unavailable and identify its historical or intended controls clearly.
  Retention is a record of interest, not a commitment to reintroduce the feature.
- Read status together with Access and Entry; use the [status definitions](REFERENCE.md#reading-the-catalogue).
  A configured feature switch is a condition, not proof of removal. Current describes source-reviewed
  availability, not a browser test result.
- Add an optional **Coverage:** test link when useful; omit it when no useful link exists.
  The link identifies supporting tests and does not claim they were run. Report runtime results
  separately from source review.
- Run `pnpm run docs:stories` after adding or editing a story; it writes the tables in the [index](README.md) and [coverage matrix](COVERAGE.md).
- Update the [shared reference](REFERENCE.md) and [decision gaps](GAPS.md) alongside affected stories.
  Verify the source rather than inheriting stale copy. In the matrix, New means newly documented,
  not newly implemented; list those stories in its **New** sentence. Record differences between agreed decisions and current implementation
  without silently changing either.

## Diagram conventions

- Every story has a **User flow** chart in a `mermaid` fence, which GitHub renders as a diagram. It
  uses screens, actions, decisions and outcomes that a person understands.
- Keep diagrams focused on the story. Include meaningful choices, cancellation and failure
  outcomes where they affect the journey. Avoid repeating every validation or security rule.
- Keep materially different refusals, no-ops and outcomes after commit visible.
- For hidden, removed or planned features, label the intended user journey as unavailable.
  The diagram must not imply an unavailable journey currently executes.
- Check Mermaid syntax and representative rendering when changing diagrams. Syntax checks do
  not establish behavioural correctness; reconcile labels and branches against source.
