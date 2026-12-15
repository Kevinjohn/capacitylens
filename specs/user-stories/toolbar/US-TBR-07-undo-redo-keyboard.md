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

## Code flow

```mermaid
flowchart TD
  SHELL["useAppShellViewModel installs useGlobalShortcuts"] --> KEY["handleHistoryShortcut matches Meta or Ctrl and Z even with Alt or repeat"]
  KEY --> GUARD{"Composition, native select, text entry, open modal dialog or dirty form?"}
  GUARD -->|Yes| YIELD["Return before preventDefault"]
  GUARD -->|No| DISPATCH["preventDefault; Shift selects redoPlanning, otherwise undoPlanning"]
  DISPATCH --> STORE{"planningSessionSlice: Viewer or intents suspended?"}
  STORE -->|Yes| NO["Return false without a request"]
  STORE -->|No| CACHE{"planningCache.step: context, revision and server history ready?"}
  CACHE -->|No| NO
  CACHE -->|Yes| CALL["Send api.planning_undo.store or api.planning_redo.store"]
  CALL -->|Acknowledged| DONE["runHistoryStepWithNotice shows Change undone or redone"]
  CALL -->|E_EMPTY_HISTORY| EXPIRED["runHistoryStepWithNotice shows the two-hour expiry warning"]
  CALL -->|Stale revision, other 409 or 403| SUPPRESS["isShownByPlanningState suppresses caller toast"]
  CALL -->|Other rejection| ERROR["runHistoryStepWithNotice sets a shell notice"]
```

The shortcut guard recognizes open modal dialogs and alert dialogs across portals. Closed and explicitly nonmodal elements are excluded. The request hands off to the [history controllers and result paths](US-TBR-06-undo-redo-buttons.md#code-flow).

**Code references:**

- [useAppShellViewModel.ts](../../../apps/frontend/src/components/useAppShellViewModel.ts#L46)
- [globalShortcuts.ts](../../../apps/frontend/src/components/app-shell/globalShortcuts.ts#L34)
- [planningHistoryNotice.ts](../../../apps/frontend/src/store/planningHistoryNotice.ts#L10)
- [shortcutFilters.ts](../../../apps/frontend/src/lib/shortcutFilters.ts#L19)
- [dialogs.tsx](../../../apps/frontend/src/components/common/dialogs.tsx#L77)
- [alert-dialog.tsx](../../../apps/frontend/src/components/ui/alert-dialog.tsx#L61)
- [AppShell.keyboard.test.tsx](../../../apps/frontend/src/components/AppShell.keyboard.test.tsx#L100)
- [planningSessionSlice.ts](../../../apps/frontend/src/store/slices/planningSessionSlice.ts#L219)
- [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts#L620)
- [planningTransport.ts](../../../apps/frontend/src/data/planning/planningTransport.ts#L126)
- [planning_history_step_service.ts](../../../apps/backend/app/services/planning/planning_history_step_service.ts#L20)
