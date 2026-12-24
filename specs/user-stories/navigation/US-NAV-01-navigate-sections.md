# US-NAV-01 — Navigate permitted sections

As an Owner, Admin, Editor, or Viewer, I want to open the sections available to my role so that I can reach my company work.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer; section visibility and write controls follow role permissions.

**Entry:** Sidebar links, direct route, command palette, or keyboard focus on **Skip to content**

**Documentation:** [Settings](../../docs/using/settings.md)

**Source:** [AppSidebar.tsx](../../../apps/frontend/src/components/AppSidebar.tsx); [AppShell.tsx](../../../apps/frontend/src/components/AppShell.tsx)

## Acceptance criteria

- On Settings, Team & access, Resources, Activities and Time off, use Left and Right to move between tabs and Enter or Space to select one. The selected tab is underlined and tinted.
- **Settings** opens **Company setup** by default. Choose **Scheduling features**, **My display** or **Data and support** to display that panel. The selected tab has a clear underline and background. Back and Forward restore earlier sections. The direct import link opens **Data and support** with **Import and export** expanded.
- **Team & access** uses tabs. The selected tab has the same clear underline and background. Switching sections stays within the page.
- Switching pages starts the new page at the top. A link to a particular section or record takes precedence, including archived parents and settings sections.
- Selecting a permitted destination renders its page and preserves valid deep links; a safe trailing-slash page request redirects to the trimmed address with its query preserved. Unmatched page addresses follow [Recover from an unmatched address](US-NAV-18-not-found-route.md). A direct link to Overview or Diagnostics without access, or to Disciplines while disciplines are off, returns to the Schedule. The sidebar lists the working destinations, **Team & access** and **Settings**, then **Help** and **Account**; Diagnostics is reached from Help or the command palette, not the sidebar.

- Tab to **Skip to content** and activate it to move to the main content. Schedule, Capacity Overview and Time off wait for the company date when loading a permitted destination.

## User flow

```mermaid
flowchart TD
  human1["Start at any valid application URL"]
  human2["Choose a permitted sidebar or command palette destination, or Diagnostics from Help"]
  human3["Destination page opens"]
  human4["Direct link or reload"]
  human5["requested page opens"]
  human1 --> human2
  human2 --> human3
  human1 --> human4
  human4 -->|Known page address| human5
  human4 -->|Safe trailing slash| TRIM["Redirect to the trimmed URL with its query"]
  TRIM --> human5
  human4 -->|Unmatched page address| UNKNOWN["See Page not found or the access screen"]
  human1 -->|Tab then activate Skip to content| SKIP["Move to the main page content"]
  human4 -->|Destination disallowed| SCHEDULE["Return to Schedule"]
```
