# US-NAV-15 — Recognise action meaning and product identity

As a company member, I want consistent semantic colours so that I can recognise product, positive, and destructive actions.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Navigation and action buttons

**Documentation:** [Help](../../docs/using/help.md)

**Source:** [AppSidebar.tsx](../../../apps/frontend/src/components/AppSidebar.tsx); [button.tsx](../../../apps/frontend/src/components/ui/button.tsx)

## Acceptance criteria

- Buttons use semantic variants in both light and dark schemes. The default is green, outline/secondary/ghost variants are neutral, destructive and soft-danger variants use danger colours, and link-style buttons use the brand colour. Text and accessible names identify the individual actions, with icons as additional cues where present.

## User flow

```mermaid
flowchart TD
  human1["Scan navigation and actions"]
  human2["Positive, neutral, destructive or link intent is conveyed"]
  human3["Read the action label or accessible name"]
  human1 --> human2
  human2 --> human3
```
