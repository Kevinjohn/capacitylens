# US-TBR-07 — Undo / Redo with keyboard shortcuts

As an Editor, I want keyboard shortcuts for Undo and Redo so that I can reverse planning changes quickly while preserving text entry.

**Status:** Current

**Access:** Editor, Admin or Owner to perform a history step. Company-shell shortcut capture also applies to viewers.

**Entry:** Company-shell pages → ⌘Z or Ctrl+Z; ⌘⇧Z or Ctrl+Shift+Z

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [globalShortcuts.ts](../../../apps/frontend/src/components/app-shell/globalShortcuts.ts)

## Acceptance criteria

- ⌘Z (Mac) or Ctrl+Z (Windows/Linux) requests Undo. Add Shift to request Redo. The handler also matches with Alt held or on repeated keydown.
- The handler follows pages mounted inside the company shell. Sign-in, limited access and the unmatched page are outside that shell. It yields to inputs, textareas, native selects, editable content, IME composition, an open modal dialog or alert dialog or a dirty form.
- When the chord is captured, the browser’s default is prevented before the store checks permission and history, including for a Viewer. An unavailable direction sends no request. The shortcut shows the same toasts as the toolbar; see [Undo / Redo toolbar buttons](US-TBR-06-undo-redo-buttons.md) for history results.

## User flow

```mermaid
flowchart TD
  A["Press Undo or Redo on a company-shell page"] --> GUARD{"Does the current input need the chord?"}
  GUARD -->|Text entry, native select, IME, modal dialog or dirty form| KEEP["Leave the chord to the current context"]
  GUARD -->|No| READY{"Planning has this history step ready?"}
  READY -->|No| NONE["No planning change"]
  READY -->|Yes| ACTION["Request the same step as from the Schedule toolbar"]
```
