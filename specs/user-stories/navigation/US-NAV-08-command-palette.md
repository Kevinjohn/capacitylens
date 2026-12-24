# US-NAV-08 — Jump with the command palette

As a company member, I want to search available pages and schedule destinations with the keyboard or a pointer so that I can navigate quickly.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer on company-shell pages, including eligible Account; results respect destination access

**Entry:** ⌘K / Ctrl+K; palette search and result controls

**Documentation:** [Jump to a page with the command palette](../../docs/using/read-the-schedule.md#jump-to-a-page-with-the-command-palette)

**Source:** [CommandPalette.tsx](../../../apps/frontend/src/components/CommandPalette.tsx); [buildPaletteItems.ts](../../../apps/frontend/src/components/buildPaletteItems.ts)

## Acceptance criteria

- The palette opens from ⌘K / Ctrl+K and focuses its search field. Global **Search** buttons are not shown in the sidebar, collapsed rail or narrow page header. Unsaved changes show the Cancel or Save notice instead.
- ⌘K / Ctrl+K toggles the palette and focuses search on open. The chord yields during IME composition and when another modal dialog or alert dialog is open. Unsaved form changes are checked first and show the Cancel or Save notice.
- With no query, the palette lists **Go to today** and every page the role can open; Overview, Diagnostics and Disciplines appear only when available; Diagnostics is listed here and on Help, not in the sidebar. Typing fuzzy-matches result names and visible context, up to five per section. **People** can include enabled placeholders and external parties. Projects include active Internal projects. Sublabels show visible context such as a person’s job title or a project's client. A valid YYYY-MM-DD query offers **Go to date {date}**.
- Selecting a page opens it. A resource opens Schedule, clears filters and requests a scroll to its row. The jump remains pending if the row is unavailable. Expand its discipline or fallback band to complete the jump. With disciplines disabled, this can be a collapsed fallback band even for a person with a stored discipline. Project and client results start from empty Schedule filters and apply the selected restriction. Selecting an activity opens Activities on the page containing that row and clears the previous list search, even if the same activity is selected again. **Go to today** and **Go to date {date}** centre Schedule on the configured week without changing zoom. If the company date has yet to load, **Go to today** opens Schedule and leaves the viewport unchanged.

- Search fuzzy-matches result names and their visible context, including people's job titles and the client shown under a project. Name matches come before context matches within each result section; Clients appear before context-matched Projects so a direct client match is first. Search limits input to 256 UTF-16 code units, shows feedback for an overlong paste, and displays a no-results message. Use ↑ or ↓ to move one result. Ctrl+N or Ctrl+J moves down, and Ctrl+P moves up. Ctrl+K also reaches the shell toggle. Home or ⌘↑ selects the first result and End or ⌘↓ selects the last. Alt+↑ or Alt+↓ selects the first result in the adjacent section when there is one, otherwise it moves one result. Enter selects and Escape closes.

## User flow

```mermaid
flowchart TD
  shortcut["Press Cmd/Ctrl+K in the company workspace"] --> gate{"Is the chord available?"}
  gate -->|Unsaved changes| notice["Read the notice to Save or Cancel the open form"]
  gate -->|IME composition or dialog guard| remain["Current view stays open"]
  gate -->|Yes| open["Palette opens with search focused"]
  open --> search["Search pages or items, enter a date, or choose Today"]
  search -->|No match or overlong paste| feedback["See feedback and adjust the query"]
  feedback --> search
  search -->|Page| destination["Open the destination page"]
  search -->|Activity| activity["Open a fresh activity list on the selected row page"]
  search -->|Project or client| filtered["Schedule clears its filters and applies that choice"]
  search -->|Resource| row["Schedule clears filters and looks for the resource row"]
  row -->|Group containing the row stays collapsed| expand["Expand the relevant discipline or fallback band to complete the jump"]
  search -->|Today or date| week["Schedule opens at the configured week"]
  open -->|Escape, backdrop or chord| close["Palette closes"]
```
