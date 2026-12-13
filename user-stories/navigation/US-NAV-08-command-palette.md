# US-NAV-08 — Jump with the command palette

As a company member, I want to search available pages and schedule destinations with the keyboard or a pointer so that I can navigate quickly.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer on company-shell pages, including eligible Account; results respect destination access

**Entry:** **Search** in the sidebar or narrow page header, ⌘K / Ctrl+K; palette search and result controls

**Documentation:** [Jump to a page with the command palette](../../docs-src/using/read-the-schedule.md#jump-to-a-page-with-the-command-palette)

**Source:** [CommandPalette.tsx](../../apps/frontend/src/components/CommandPalette.tsx); [buildPaletteItems.ts](../../apps/frontend/src/components/buildPaletteItems.ts)

## Acceptance criteria

- Select **Search** in the expanded sidebar, the search icon on the collapsed rail, or **Search** in the narrow page header to open the same palette and focus its search field. Unsaved changes show the Cancel or Save notice instead.
- ⌘K / Ctrl+K toggles the palette and focuses search on open. The chord yields during IME composition and when another modal dialog or alert dialog is open. Unsaved form changes are checked first and show the Cancel or Save notice.
- With no query, the palette lists **Go to today** and every page the role can open; Overview, Diagnostics and Disciplines appear only when available; Diagnostics is listed here and on Help, not in the sidebar. Typing fuzzy-matches result names and visible context, up to five per section. **People** can include enabled placeholders and external parties. Projects include active Internal projects. Sublabels show visible context such as a person’s job title or a project's client. A valid YYYY-MM-DD query offers **Go to date {date}**.
- Selecting a page opens it. A resource opens Schedule, clears filters and requests a scroll to its row. The jump remains pending if the row is unavailable. Expand its discipline or fallback band to complete the jump. With disciplines disabled, this can be a collapsed fallback band even for a person with a stored discipline. Project and client results start from empty Schedule filters and apply the selected restriction. Selecting an activity opens Activities on the page containing that row and clears the previous list search, even if the same activity is selected again. **Go to today** and **Go to date {date}** centre Schedule on the configured week without changing zoom. If the company date has yet to load, **Go to today** opens Schedule and leaves the viewport unchanged.

- Search fuzzy-matches result names and their visible context, including people's job titles and the client shown under a project. Name matches come before context matches within each result section; Clients appear before context-matched Projects so a direct client match is first. Search limits input to 256 UTF-16 code units, shows feedback for an overlong paste, and displays a no-results message. Use ↑ or ↓ to move one result. Ctrl+N or Ctrl+J moves down, and Ctrl+P moves up. Ctrl+K also reaches the shell toggle. Home or ⌘↑ selects the first result and End or ⌘↓ selects the last. Alt+↑ or Alt+↓ selects the first result in the adjacent section when there is one, otherwise it moves one result. Enter selects and Escape closes.

## User flow

```mermaid
flowchart TD
  trigger["Select Search"] -->|Clean form| open
  trigger -->|Unsaved changes| notice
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

## Code flow

The keyboard guard recognizes open dialogs and alert dialogs across portals, excludes nonmodal elements and allows the palette to handle its own toggle. See [Schedule date navigation](../toolbar/US-TBR-03-today.md#code-flow).

```mermaid
flowchart TD
  trigger["Sidebar or narrow header calls openPalette"] -->|Clean form| open
  trigger -->|Dirty form| notice
  key["AppShell view model’s useGlobalShortcuts receives Cmd or Ctrl+K"] --> guard{"handlePaletteShortcut allows toggle?"}
  guard -->|First check, composition| exit["Leave palette state unchanged"]
  guard -->|Next check, dirty form| notice["Prevent default and publish Unsaved changes once per non-repeated keydown"]
  guard -->|Then another open modal dialog| exit
  guard -->|repeat with clean form| repeated["Prevent default without toggling"]
  guard -->|allowed| open["Toggle paletteOpen; GatedApp mounts CommandPalette while clean"]
  open --> build["usePaletteItems calls buildPaletteItems with visible routes and active scoped data"]
  build -->|empty query| base["Offer Today and visible pages"]
  build -->|query| search["Fuzzy-match result labels and visible context, then add date action for valid ISO date"]
  search -->|No matches| empty["PaletteResults renders no-results message"]
  open -->|Overlong paste| error["rejectOverlongQueryPaste blocks and CommandInput exposes field error"]
  base --> pick["PaletteResults invokes the selected onSelect"]
  search --> active["CommandPalette.navigateResults moves the active option and CommandInput exposes aria-activedescendant"]
  active -->|Enter| execute["Call activeItem.onSelect"]
  execute --> nav
  execute --> activity
  execute --> schedule
  execute --> lens
  execute --> jump
  search -->|Pointer selection| pick
  pick -->|page| nav["Navigate to the destination route"]
  pick -->|activity| activity["Navigate to the encoded activity hash"]
  activity --> route["ActivityRoute keys ActivityList by location and passes the decoded ID"]
  pick -->|Today or date| schedule["Navigate to Schedule and call goToToday or goToDate"]
  pick -->|Project or client| lens["Navigate to Schedule and set that lens from empty filters"]
  pick -->|Resource| jump["Navigate to Schedule and call jumpToResource, which resets filters and opens its resolved group key"]
  jump --> scroll{"useSchedulerGridVirtualization finds the row in the virtual layout?"}
  scroll -->|Yes| consume["Scroll and consume the jump request"]
  scroll -->|No, including a stored discipline with its fallback band collapsed| wait["Request remains while the row is unavailable"]
  nav --> close["onClose clears paletteOpen"]
  activity --> close
  schedule --> close
  lens --> close
  jump --> close
  open -->|Escape or backdrop| close
```

The activity path continues in [Browse activities](../activities/US-ACT-06-browse-activities.md#code-flow).

**Code references:** [ActivityRoute](../../apps/frontend/src/router.tsx#L136) · [useSchedulerGridVirtualization.ts:81](../../apps/frontend/src/components/scheduler/useSchedulerGridVirtualization.ts#L81) · [Resource jump state](../../apps/frontend/src/store/slices/schedulerSlice.ts#L110) · [schedulerModel.ts:130](../../apps/frontend/src/components/scheduler/schedulerModel.ts#L130) · [resourceGrouping.ts:74](../../apps/frontend/src/lib/resourceGrouping.ts#L74) · [globalShortcuts.ts:19](../../apps/frontend/src/components/app-shell/globalShortcuts.ts#L19) · [shortcutFilters.ts:18](../../apps/frontend/src/lib/shortcutFilters.ts#L18) · [AppShell.tsx:106](../../apps/frontend/src/components/AppShell.tsx#L106) · [CommandPalette.tsx:49](../../apps/frontend/src/components/CommandPalette.tsx#L49) · [CommandPalette.tsx:155](../../apps/frontend/src/components/CommandPalette.tsx#L155) · [buildPaletteItems.ts:45](../../apps/frontend/src/components/buildPaletteItems.ts#L45) · [buildPaletteItems.ts:97](../../apps/frontend/src/components/buildPaletteItems.ts#L97) · [buildPaletteItems.ts:192](../../apps/frontend/src/components/buildPaletteItems.ts#L192)
