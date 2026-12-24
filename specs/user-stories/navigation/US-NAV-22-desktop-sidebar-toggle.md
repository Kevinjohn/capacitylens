# US-NAV-22 — Collapse or expand desktop navigation

As a company member, I want to collapse or expand the desktop sidebar so that I can choose how much screen space navigation uses.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer.

**Entry:** Sidebar header button (accessible name **Collapse menu** or **Expand menu**); ⌘B or Ctrl+B.

**Documentation:** [Read the schedule](../../docs/using/read-the-schedule.md)

**Source:** [AppSidebar.tsx](../../../apps/frontend/src/components/AppSidebar.tsx); [sidebar.tsx](../../../apps/frontend/src/components/ui/sidebar.tsx); [DECISIONS.md](../../decisions.md)

## Acceptance criteria

- The header button and shortcut toggle the desktop sidebar between expanded and icon-only states. With no stored preference, it starts closed at a viewport width of 1023 px or less or a height of 480 px or less, and open otherwise. If storage fails, the current app still remembers the choice. The button’s accessible name tracks the action. The shortcut matches lowercase b with ⌘ or Ctrl and can repeat while held. See [mobile navigation](US-NAV-09-mobile-affordances.md) for the sheet at narrow widths. The shortcut yields to text entry, IME composition or an open modal dialog or alert dialog.

## User flow

```mermaid
flowchart TD
  trigger["Use sidebar button or Cmd/Ctrl+B"] -->|allowed context| toggle["Sidebar expands or collapses"]
  trigger -->|text entry, IME composition, or modal dialog| yielded["Shortcut stays with that context"]
```
