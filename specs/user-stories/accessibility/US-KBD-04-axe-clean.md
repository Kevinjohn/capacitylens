# US-KBD-04 — Keep key screens accessible

As an accessibility reviewer, I want key schedule and form screens checked against WCAG criteria so that serious barriers are detected.

**Status:** Current

**Access:** Engineering and accessibility maintainers run the checks. Audited screens use seeded application access and their own role requirements.

**Entry:** Browser suite `e2e/a11y.db.spec.ts` covering Schedule and Time off draw mode, allocation and resource forms, archive confirmation, empty Schedule and Diagnostics

**Documentation:** [Help](../../docs/using/help.md)

**Source:** [a11y.db.spec.ts](../../../e2e/a11y.db.spec.ts)

## Acceptance criteria

- Eleven axe scenarios assert zero serious or critical findings against the WCAG 2.0 and 2.1 A/AA rule tags: Schedule, Time off draw mode, allocation editor and empty Schedule each in light and dark, plus resource form, dark archive confirmation and Diagnostics.
- Two other browser checks assert toolbar reflow at 320 CSS px and that a focused allocation bar is clear of the sticky Schedule header and left column.

## User flow

```mermaid
flowchart TD
  RUN["Maintainer runs the accessibility browser suite"] --> CHECK{"Which coverage scenario?"}
  CHECK -->|Eleven axe cases| SCAN["Review Schedule and Time off modes, allocation and resource forms, archive confirmation, empty Schedule and Diagnostics findings"]
  CHECK -->|Two behaviour cases| BEHAVIOUR["Review 320 px toolbar reflow and sticky-bar focus visibility"]
  SCAN --> REPORT["Inspect any failed assertions"]
  BEHAVIOUR --> REPORT
```

## Code flow

These checks establish the suite’s assertion scope.

```mermaid
flowchart TD
  spec["e2e/a11y.db.spec.ts opens the actual seeded app surfaces"] --> kind{"Which assertion?"}
  kind -->|axe| settle["settledAxe disables CSS motion"]
  settle --> scan["AxeBuilder scans with WCAG 2.0 and 2.1 A and AA tags"]
  scan --> assert["Assert zero serious or critical violations"]
  kind -->|reflow| narrow["At 320 CSS px assert toolbar does not overflow horizontally"]
  kind -->|focused allocation| focus["Focus the obscured bar and assert it clears sticky header and resource column"]
```

**Code references:** [a11y.db.spec.ts:14](../../../e2e/a11y.db.spec.ts#L14) · [a11y.db.spec.ts:74](../../../e2e/a11y.db.spec.ts#L74) · [a11y.db.spec.ts:136](../../../e2e/a11y.db.spec.ts#L136) · [a11y.db.spec.ts:156](../../../e2e/a11y.db.spec.ts#L156) · [a11y.db.spec.ts:188](../../../e2e/a11y.db.spec.ts#L188) · [a11y.db.spec.ts:214](../../../e2e/a11y.db.spec.ts#L214) · [a11y.db.spec.ts:225](../../../e2e/a11y.db.spec.ts#L225) · [a11y.db.spec.ts:251](../../../e2e/a11y.db.spec.ts#L251)
