# US-KBD-06 — Scan management forms at different widths

As a company member, I want labelled form controls to remain clear on desktop and narrow screens so that I can complete supported forms.

**Status:** Current

**Access:** Owner, Admin, Editor; visibility and writes are role-gated

**Entry:** Resource, External party, Discipline, Client, Project, Activity, and Time off forms

**Documentation:** [Help](../../docs/using/help.md)

**Source:** [buildProductFieldLayoutProps.ts](../../../apps/frontend/src/components/common/fields/buildProductFieldLayoutProps.ts)

## Acceptance criteria

- Shared compact fields align the label and control in a 25/75 grid on wider screens and stack at narrow widths. The setting applies per supported field. Dates and the working-day table can use their own layouts.
- Native text and number inputs keep their label association. Select triggers use an ID for their visible label, segmented groups use an accessible group name, and the Working days fieldset uses a legend with each radio named by both day and choice.
- External party, Discipline, Client, Project, Activity and Time off forms use shared field controls for the applicable fields. The label/control layout stacks at narrow widths.
- Allocation dialogs keep scheduling controls grouped in a two- or three-column date span on wider screens and stack them at narrow widths.
- Allocation dialog Save and Cancel stay pinned below the scrollable form content; footer actions stack on narrow screens and align on wider screens.

## User flow

```mermaid
flowchart TD
  human1["Open a supported management form or allocation dialog"]
  human2["Labels and controls align at wider widths"]
  human3["Narrow viewport"]
  human4["Labels stack above controls"]
  human5["Conditional and required fields remain labelled"]
  human1 --> human2
  human2 --> human3
  human3 --> human4
  human4 --> human5
  human1 -->|Allocation dialog| ALLOCATION["Start, End and load controls stay grouped and stack on narrow screens"]
```
