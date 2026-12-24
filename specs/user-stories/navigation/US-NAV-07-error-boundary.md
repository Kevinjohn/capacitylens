# US-NAV-07 — Recover from a rendering error

As a company member, I want a clear recovery action after an unexpected display failure so that I can reload the application.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Something went wrong screen → Reload

**Documentation:** [Faq](../../docs/using/faq.md)

**Source:** [ErrorBoundary.tsx](../../../apps/frontend/src/components/common/ErrorBoundary.tsx)

## Acceptance criteria

- An uncaught rendering failure displays **Something went wrong**, a resolved error or fallback message, and **Reload**. Ordinary interaction and API failures use their own error handling.

## User flow

```mermaid
flowchart TD
  human1["A rendering failure occurs"]
  human2["Recovery screen explains the failure"]
  human3["Select Reload"]
  human4["Application restarts"]
  human1 --> human2
  human2 --> human3
  human3 --> human4
```
