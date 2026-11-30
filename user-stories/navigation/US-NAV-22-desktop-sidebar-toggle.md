# US-NAV-22 — Collapse or expand desktop navigation

As a company member, I want to collapse or expand the desktop sidebar so that I can choose how much screen space navigation uses.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer.

**Entry:** Sidebar header button (accessible name **Collapse menu** or **Expand menu**); ⌘B or Ctrl+B.

**Documentation:** [Read the schedule](../../docs-src/using/read-the-schedule.md)

**Source:** [AppSidebar.tsx](../../apps/frontend/src/components/AppSidebar.tsx); [sidebar.tsx](../../apps/frontend/src/components/ui/sidebar.tsx); [DECISIONS.md](../../DECISIONS.md)

## Acceptance criteria

- The header button and shortcut toggle the desktop sidebar between expanded and icon-only states. With no stored preference, it starts closed at a viewport width of 1023 px or less or a height of 480 px or less, and open otherwise. If storage fails, the current app still remembers the choice. The button’s accessible name tracks the action. The shortcut matches lowercase b with ⌘ or Ctrl and can repeat while held. See [mobile navigation](US-NAV-09-mobile-affordances.md) for the sheet at narrow widths. The shortcut yields to text entry, IME composition or an open element marked `aria-modal="true"`. Dialogs without that marker can still allow the chord to toggle navigation.

## User flow

```mermaid
flowchart TD
  trigger["Use sidebar button or Cmd/Ctrl+B"] -->|allowed context| toggle["Sidebar expands or collapses"]
  trigger -->|text entry, IME composition, or marked dialog| yielded["Shortcut stays with that context"]
```

## Code flow

The keyboard guard recognizes the explicit aria-modal marker on FormDialog and PersonScheduleSheet. The shared AlertDialog, mobile Sheet and palette content omit it. See [US-NAV-09](US-NAV-09-mobile-affordances.md#code-flow) for the mobile sheet.

```mermaid
flowchart TD
  pref["readRuntimeInitialState chooses stored sidebarOpen or small-viewport closed / larger-viewport open"] --> provider["GatedApp passes controlled open and setSidebarOpen to SidebarProvider"]
  provider --> button["SidebarTrigger shows the current Expand or Collapse label"]
  button -->|click| toggle["toggleSidebar selects the desktop setOpen path"]
  key["useSidebarKeyboardShortcut receives Cmd or Ctrl with lowercase b"] --> guard{"Text entry, composition or an open aria-modal dialog?"}
  guard -->|yes| skip["Leave the keyboard event to its context"]
  guard -->|no| toggle
  toggle --> state["SidebarProvider onOpenChange invokes setSidebarOpen"]
  state --> persist["writeStoredSidebarOpen persists best-effort and runtime publishes the new state"]
  persist --> provider
```

**Code references:** [FormDialog](../../apps/frontend/src/components/common/dialogs.tsx#L189) · [PersonScheduleSheet](../../apps/frontend/src/components/person-schedule/PersonScheduleSheet.tsx#L24) · [AlertDialog content](../../apps/frontend/src/components/ui/alert-dialog.tsx#L61) · [Sheet content](../../apps/frontend/src/components/ui/sidebar.tsx#L248) · [Palette content](../../apps/frontend/src/components/CommandPalette.tsx#L168) · [AppSidebar.tsx:76](../../apps/frontend/src/components/AppSidebar.tsx#L76) · [AppShell.tsx:110](../../apps/frontend/src/components/AppShell.tsx#L110) · [sidebar.tsx:76](../../apps/frontend/src/components/ui/sidebar.tsx#L76) · [sidebar.tsx:123](../../apps/frontend/src/components/ui/sidebar.tsx#L123) · [shortcutFilters.ts:18](../../apps/frontend/src/lib/shortcutFilters.ts#L18) · [readRuntimeInitialState](../../apps/frontend/src/store/slices/runtimeSlice.ts#L73) · [setSidebarOpen](../../apps/frontend/src/store/slices/runtimeSlice.ts#L170) · [Desktop sidebar defaults and storage](../../apps/frontend/src/lib/displayPrefs.ts#L163)
