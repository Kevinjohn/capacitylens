# US-KBD-06 — Scan management forms at different widths

As a company member, I want labelled form controls to remain clear on desktop and narrow screens so that I can complete supported forms.

**Status:** Current

**Access:** Owner, Admin, Editor; visibility and writes are role-gated

**Entry:** Resource, External party, Discipline, Client, Project, Activity, and Time off forms

**Documentation:** [Help](../../docs/using/help.md)

**Source:** [dialog-layout.db.spec.ts](../../../e2e/dialog-layout.db.spec.ts)

## Acceptance criteria

- Shared compact fields align the label and control in a 25/75 grid on wider screens and stack at narrow widths. The setting applies per supported field. Dates and the working-day table can use their own layouts.
- Native text and number inputs keep their label association. Select triggers use an ID for their visible label, segmented groups use an accessible group name, and the Working days fieldset uses a legend with each radio named by both day and choice.
- Browser tests check wide and 360 px layouts for External party, Discipline, Client, Project, Activity and Time off forms. Resource provides the layout reference. The Add client case also checks long label wrapping and the required error association.
- Allocation dialogs keep scheduling controls grouped in a two- or three-column date span on wider screens and stack them at narrow widths; focused component tests cover Hours, Days, Blocks and external-resource variants.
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

## Code flow

```mermaid
flowchart TD
  FORM["Management form renders shared input controls"] --> OPT{"Field uses label-control layout?"}
  OPT -->|Yes| WIDTH{"buildProductFieldLayoutProps adds marker and small breakpoint grid"}
  WIDTH -->|Wide| GRID["One-to-three label/control columns"]
  WIDTH -->|Narrow| STACK["Label stacks above control"]
  OPT -->|Field uses its own layout| CONTROL{"Accessible association by control type"}
  GRID --> CONTROL
  STACK --> CONTROL
  CONTROL -->|Text input| TEXT["TextField htmlFor points to input ID"]
  CONTROL -->|Select| SELECT["SelectField label targets SelectTrigger ID"]
  CONTROL -->|Segmented| SEG["SegmentedField passes visible label ID or explicit accessible name"]
  CONTROL -->|Working days| RADIO["WorkingDayPicker legend names fieldset and native radio uses row and choice headers"]
  ALLOCATION["AllocationDialog renders its scheduling controls"] --> SPAN["AllocationSpanRow groups Start, End and load controls into two or three columns, then stacks them"]
  ALLOCATION --> FOOTER["FormDialog pins AllocationFooter below the scrollable body; actions stack on narrow screens"]
```

**Code references:** [SelectField.tsx:91](../../../apps/frontend/src/components/common/fields/SelectField.tsx#L91) · [SegmentedField.tsx:42](../../../apps/frontend/src/components/common/fields/SegmentedField.tsx#L42) · [WorkingDayPicker.tsx:89](../../../apps/frontend/src/components/common/fields/WorkingDayPicker.tsx#L89) · [WorkingDayPicker.tsx:148](../../../apps/frontend/src/components/common/fields/WorkingDayPicker.tsx#L148) · [buildProductFieldLayoutProps.ts:4](../../../apps/frontend/src/components/common/fields/buildProductFieldLayoutProps.ts#L4) · [textFields.tsx:95](../../../apps/frontend/src/components/common/fields/textFields.tsx#L95) · [dialog-layout.db.spec.ts:33](../../../e2e/dialog-layout.db.spec.ts#L33) · [dialog-layout.db.spec.ts:65](../../../e2e/dialog-layout.db.spec.ts#L65) · [dialog-layout.db.spec.ts:124](../../../e2e/dialog-layout.db.spec.ts#L124)

Allocation span variants are exercised in [AllocationDialog.layout.test.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.layout.test.tsx#L68) and rendered by [AllocationDialogFieldLayout.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialogFieldLayout.tsx#L21). The pinned footer uses [FormDialog](../../../apps/frontend/src/components/common/dialogs.tsx#L195) and [AllocationFooter](../../../apps/frontend/src/components/scheduler/AllocationFooter.tsx#L40).
