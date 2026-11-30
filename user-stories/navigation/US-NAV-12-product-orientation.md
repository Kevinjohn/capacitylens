# US-NAV-12 — Understand the product at entry

As a company member, I want concise product guidance when I enter so that I can understand the schedule without being blocked.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Automatically shown orientation; Help → How CapacityLens works

**Documentation:** [What Is Capacitylens](../../docs-src/getting-started/what-is-capacitylens.md)

**Source:** [ProductOrientation.tsx](../../apps/frontend/src/components/ProductOrientation.tsx); [useProductOrientation.ts](../../apps/frontend/src/components/useProductOrientation.ts); [HelpView.tsx](../../apps/frontend/src/components/HelpView.tsx)

## Acceptance criteria

- Eligible users see non-blocking guidance, and the heading receives focus on entry. Changing to a different eligible scope can remount and focus the guidance again. **Got it** dismisses it using a versioned device preference for the person and company or no-company scope. The current mount remembers the dismissal when storage is unavailable. **How CapacityLens works** on Help reopens and focuses the guidance, and dismissal attempts to restore focus when that Help button still exists in the same scope.

## User flow

```mermaid
flowchart TD
  human1["Enter an eligible company or Account page"]
  human2["Product orientation appears and focuses its heading"]
  human3["Dismiss it"]
  human4["Help → How CapacityLens works reopens it"]
  human1 --> human2
  human2 --> human3
  human3 --> human4
```

## Code flow

```mermaid
flowchart TD
  shell["AppShell calls useProductOrientation with user and company IDs"] --> subject["resolveProductOrientationSubject selects the identity"]
  subject --> scope["Hook reads live versioned browser preference by identity and company or no-company unless the current mount has an override"]
  scope -->|Not dismissed| render["ProductOrientation renders the guidance"]
  scope -->|Dismissed| hidden["Keep guidance hidden"]
  help["HelpView offers How CapacityLens works"] --> show["Outlet showOrientation makes it visible and records the triggering button"]
  show --> render
  render -->|Initial mount, scope remount or explicit request| focus["ProductOrientation scrolls to and focuses its heading"]
  render -->|Got it| dismiss["Attempt to persist dismissal and hide for the current mount"]
  dismiss --> restore["Try to focus the still-available Help button recorded for the same scope"]
```

**Code references:** [AppShell.tsx](../../apps/frontend/src/components/AppShell.tsx#L95) · [AppShell.tsx](../../apps/frontend/src/components/AppShell.tsx#L218) · [useProductOrientation.ts](../../apps/frontend/src/components/useProductOrientation.ts#L10) · [ProductOrientation.tsx](../../apps/frontend/src/components/ProductOrientation.tsx#L17) · [HelpView.tsx](../../apps/frontend/src/components/HelpView.tsx#L34) · [productOrientation.ts](../../apps/frontend/src/lib/productOrientation.ts#L9) · [AppShell.productOrientation.test.tsx](../../apps/frontend/src/components/AppShell.productOrientation.test.tsx#L123) · [AppShell.productOrientation.test.tsx](../../apps/frontend/src/components/AppShell.productOrientation.test.tsx#L151)
