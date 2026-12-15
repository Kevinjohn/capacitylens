# US-NAV-09 — Use navigation on a narrow screen

As a company member viewing a narrow screen, I want compact navigation and a usable schedule view so that I can inspect information on that device.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Sidebar toggle, mobile Sidebar sheet, or portrait phone orientation prompt

**Documentation:** [Read The Schedule](../../docs/using/read-the-schedule.md)

**Source:** [AppSidebar.tsx](../../../apps/frontend/src/components/AppSidebar.tsx); [AppShell.tsx](../../../apps/frontend/src/components/AppShell.tsx)

## Acceptance criteria

- At viewport widths up to 767 px, navigation opens as a labelled sheet from the top-bar sidebar toggle or the [sidebar keyboard shortcut](US-NAV-22-desktop-sidebar-toggle.md) and closes after a destination is chosen. The trigger reports its expanded state and uses the accessible name **Expand menu** or **Collapse menu**. This journey supports inspection and navigation.
- At up to 767 px in portrait, **Best in landscape** appears in the company shell or directory recovery. Rotate to landscape to hide it or choose **Got it** to dismiss it for the current browser tab session when its storage is available, or until the current screen unmounts otherwise. Rotating back to portrait can show an undismissed hint again.

## User flow

```mermaid
flowchart TD
  human1["On a narrow screen"]
  human2["Open Sidebar sheet"]
  human3["Choose a destination"]
  human4["Sheet closes and destination appears"]
  human1 --> human2
  human2 --> human3
  human3 --> human4
  human1 -->|Portrait phone| HINT["Best in landscape appears"]
  HINT -->|Rotate to landscape| HIDE["Hint hides"]
  HIDE -->|Rotate back without dismissing| HINT
  HINT -->|Got it| DISMISS["Dismiss for this tab if storage is available, or until the screen unmounts"]
```

## Code flow

The desktop open preference is a separate path in [US-NAV-22](US-NAV-22-desktop-sidebar-toggle.md#code-flow).

```mermaid
flowchart TD
  provider["SidebarProvider reads useIsMobile and initializes openMobile false"] --> trigger["GatedMain renders MobileSidebarTrigger at narrow widths"]
  trigger --> action["SidebarTrigger calls toggleSidebar"]
  shortcut["US-NAV-22 shortcut passes the keyboard guard"] --> action
  action --> state["Mobile branch changes openMobile"]
  state --> sheet["MobileSidebar renders controlled Sheet"]
  sheet -->|dismiss| close["Sheet onOpenChange updates openMobile"]
  sheet -->|select link| nav["AppSidebar closeOnMobile sets openMobile false as NavLink navigates"]
  app["GatedApp or AppEntryGate recovery mounts RotateHint"] --> media{"Portrait phone media query and no session dismissal?"}
  media -->|Yes| hint["Render FormDialog"]
  media -->|No| hidden["Keep prompt hidden"]
  hint -->|Got it or close| store["Try sessionStorage dismissal and set mounted state"]
  hint -->|Rotate to landscape| hidden
```

**Code references:** [RotateHint.tsx:15](../../../apps/frontend/src/components/RotateHint.tsx#L15) · [AppEntryGate.tsx:24](../../../apps/frontend/src/components/AppEntryGate.tsx#L24) · [AppShell.tsx:27](../../../apps/frontend/src/components/AppShell.tsx#L27) · [AppShell.tsx:156](../../../apps/frontend/src/components/AppShell.tsx#L156) · [sidebar.tsx:73](../../../apps/frontend/src/components/ui/sidebar.tsx#L73) · [sidebar.tsx:246](../../../apps/frontend/src/components/ui/sidebar.tsx#L246) · [sidebar.tsx:371](../../../apps/frontend/src/components/ui/sidebar.tsx#L371) · [AppSidebar.tsx:36](../../../apps/frontend/src/components/AppSidebar.tsx#L36)
