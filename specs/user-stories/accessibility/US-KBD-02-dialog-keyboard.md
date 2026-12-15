# US-KBD-02 — Use dialogs with a keyboard

As a keyboard user, I want focus managed within dialogs so that I can complete or dismiss them without losing my place.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer; actions remain role-gated

**Entry:** Open a form, confirmation, schedule panel or other supported dialog. Then Tab, Escape or use its close controls

**Documentation:** [Help](../../docs/using/help.md)

**Source:** [dialog.tsx](../../../apps/frontend/src/components/ui/dialog.tsx)

## Acceptance criteria

- Open dialog primitives contain keyboard focus. Close behavior follows the owning dialog.
- In a **FormDialog**, if an interaction has already focused a field inside the dialog before the initial-focus handoff runs, focus stays on that field instead of jumping to the first field.
- In a **FormDialog**, Escape or a regular outside click closes a clean form. A Ctrl-click outside or a click while a nested select or popover is open leaves the form open. A dirty form configured to warn stays open and shows **You have unsaved changes — use Cancel or Save to close this dialog.** Explicit footer **Cancel** follows its own close action.
- FormDialog restores the connected opener, or main content if it has gone. The person schedule panel calls its own focus-restoration handler. A trigger-backed primitive can return focus to a still-mounted trigger when the owner uses primitive close behavior. Externally controlled confirmations and sheets depend on their owner’s wiring.

## User flow

```mermaid
flowchart TD
  OPEN["Open a dialog"] --> TAB["Focus enters the dialog and Tab stays inside"]
  OPEN -->|A field is focused as the dialog opens| KEEP_FOCUS["Continue in that field without focus jumping to the first field"]
  TAB --> EXIT{"How is it closed?"}
  EXIT -->|Dirty form, Escape or outside| KEEP["Unsaved-changes notice keeps the form open"]
  EXIT -->|Explicit Cancel or allowed close| CLOSE["Dialog closes"]
  EXIT -->|Confirm, where available| ACTION["Dialog owner runs the selected action and controls closing"]
  CLOSE --> RETURN["Focus returns where the dialog owner or its live trigger supports it"]
  ACTION -->|Owner closes dialog| RETURN
  ACTION -->|Deletion request pending| KEEP_OPEN["Dialog stays open with dismissal blocked while pending"]
  KEEP_OPEN -->|Refused| RETRY["Read the error, retry or dismiss"]
  KEEP_OPEN -->|Accepted| CLOSE
```

## Code flow

```mermaid
flowchart TD
  OPEN["Owner opens a Base UI Dialog, AlertDialog or Sheet"] --> OWNER{"Which dialog owns dismissal?"}
  OWNER -->|Trigger-backed primitive| BASE["Primitive focus scope contains focus and restores an available trigger on close"]
  OWNER -->|FormDialog opens| INITIAL["initialFocus skips its handoff if focus is already inside the popup; otherwise uses the touch or non-touch default"]
  INITIAL --> SCOPE["Base UI focus scope contains keyboard focus"]
  OWNER -->|FormDialog Escape or regular outside pointer| POLICY["Ignore nested overlay or Ctrl outside presses. Otherwise requestClose checks warnOnDirty and live dirtyRef"]
  POLICY -->|Dirty and warned| KEEP["Publish unsaved-changes notice"]
  POLICY -->|Clean or warning disabled| CLOSE["Call onClose"]
  OWNER -->|FormDialog footer Cancel| CLOSE
  CLOSE --> RETURN["FormDialog prevents default close focus restoration; unmount calls restoreFocus on opener or main"]
  OWNER -->|ConfirmDialog| ALERT["AlertDialog Cancel requests onCancel; confirmation calls onConfirm and delegates close to owner"]
  OWNER -->|PersonScheduleSheet| SHEET["Controlled Sheet calls onOpenChange and finalFocus invokes onRestoreFocus"]
  OWNER -->|Mobile Sheet or command palette| EXTERNAL["Controlled owner sets open state; no shared custom focus restoration"]
```

The shell shortcut guard recognizes open dialogs and alert dialogs across portals. The discipline delete confirmation blocks dismissal while the operation is pending. A settled refusal keeps the confirmation open and makes Cancel and Escape available again. See [Delete a discipline](../disciplines/US-DIS-03-delete-discipline-ungroups.md#code-flow).

See [desktop sidebar shortcut](../navigation/US-NAV-22-desktop-sidebar-toggle.md#code-flow) for the dialog check.

**Code references:** [AlertDialog content](../../../apps/frontend/src/components/ui/alert-dialog.tsx#L61) · [ConfirmDialog](../../../apps/frontend/src/components/common/dialogs.tsx#L199) · [Mobile Sheet](../../../apps/frontend/src/components/ui/sidebar.tsx#L248) · [Palette dialog](../../../apps/frontend/src/components/CommandPalette.tsx#L168) · [dialog.tsx:54](../../../apps/frontend/src/components/ui/dialog.tsx#L54) · [FormDialog focus and dismissal](../../../apps/frontend/src/components/common/dialogs.tsx#L35) · [FormDialog focus regression test](../../../apps/frontend/src/components/common/dialogs.test.tsx#L93) · [useFormDialogViewModel](../../../apps/frontend/src/components/common/dialogs.tsx#L124) · [Opener restoration](../../../apps/frontend/src/components/common/focus.ts#L5) · [PersonScheduleSheet.tsx:32](../../../apps/frontend/src/components/person-schedule/PersonScheduleSheet.tsx#L32)
