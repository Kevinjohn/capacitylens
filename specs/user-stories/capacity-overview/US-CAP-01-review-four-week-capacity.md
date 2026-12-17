# US-CAP-01 — Review capacity across four, eight or twelve weeks

As a company member, I want to compare available capacity across the selected weeks so that I can decide where upcoming work can fit.

**Status:** Current

**Access:** Owner and Admin by default; Overview access can add Editors or Everyone

**Entry:** Menu → Overview when company access allows it

**Documentation:** [overview.md](../../docs/using/overview.md)

**Source:** [CapacityOverviewView.tsx](../../../apps/frontend/src/components/capacity-overview/CapacityOverviewView.tsx)

## Acceptance criteria

- The **Overview horizon** segmented control offers **4 weeks**, **8 weeks** and **12 weeks**. It starts at **8 weeks**. The first column runs from the company’s current date to the end of its week.
- The **Cell display** segmented control offers **Ledger** by default and **Load curve**. Each shows the same capacity and remains accessible to assistive technology. The display and horizon controls sit above the Tentative, Has availability and Totals filters.
- **Tentative**, **Has availability** and **Totals** change the displayed demand, people or weekly summary; they default to on, off and off respectively. These controls are local to the page and return to their defaults when it is reopened.
- **Has availability** keeps people with at least a quarter day free in any displayed period and placeholders with positive demand. **Totals** combines the precise hours of people who pass the filter, including people in collapsed groups, before formatting.
- With disciplines enabled, people are grouped by discipline, and people without one appear under **Unassigned**; with disciplines off, people appear under **Overall**. Either fallback splits into **Studio** and **Supplementary** when an active Supplementary person exists. Each group heading collapses or expands its rows. When the table region is focused, Left and Right scroll it horizontally, and week headings stay visible while scrolling vertically.
- Active placeholders appear under **Unassigned demand** only when placeholders are enabled. External, archived and deleted resources are excluded.
- In Ledger, **No capacity** distinguishes a week without working hours from one that is fully booked. Excess bookings remain visible. Totals replace the percentage with **No capacity** when there are no working hours. In measured mode the legend sits beside the toolbar filters and follows the Totals and Tentative controls.
- When no rows match the view, **No people match this view.** appears across the table.
- With Blocks scheduling input, the page shows **Overview needs measured capacity** instead of the table. The Overview toolbar remains available above the explanation.
- Owners and Admins set Settings → **Overview access** to Admins, Admins & Editors or Everyone; the default is Admins. Owners and Admins always have access.

## User flow

```mermaid
flowchart TD
  A["Member opens Overview"] --> Gate{"Overview access granted?"}
  Gate -->|denied| Schedule["Return to Schedule"]
  Gate -->|pending| Loading["See the loader while access or company Today is pending"]
  Gate -->|allowed| Date{"Company Today available?"}
  Date -->|still loading| Loading
  Date -->|read failed| Notice["See the planning error above the page; wait for a successful read"]
  Date -->|yes| Measured{"Measured scheduling input?"}
  Measured -->|Blocks| Explanation["Show Overview needs measured capacity"]
  Measured -->|Hours or Days| Table["Open eight-week capacity in Ledger"]
  Table -->|change horizon or display controls| Result{"Any rows match the current view?"}
  Result -->|yes| Table
  Result -->|no| Empty["Show No people match this view."]
  Table -->|No working hours in a week| NO_CAPACITY["Show No capacity rather than a misleading 0%"]
  Table -->|Scroll vertically| STICKY["Keep week headings and enabled totals visible"]
  Table -->|Focus the table and press Left or Right| HORIZONTAL["Scroll across weeks"]
  Table -->|select an eligible avatar| Drawer["Open the resource schedule"]
```

## Code flow

```mermaid
flowchart TD
  Route["CapacityOverviewRoute resolves access"] -->|pending| Loading["Show Loading"]
  Route -->|denied| Schedule["Redirect to Schedule"]
  Route -->|allowed| Date["CompanyDateRoute checks company Today"]
  Date -->|still loading| Loading
  Date -->|read failed with no date| Wait["Shell shows planning error"]
  Date -->|ready| View["CapacityOverviewView → buildCapacityOverviewModel"]
  View -->|Blocks| Alert["CapacityOverviewTable shows measured-capacity alert"]
  View -->|Hours or Days| Table["CapacityTable shows filtered Ledger or Load curve"]
  Table -->|no matching rows| Empty["Show No people match this view."]
  Table -->|Totals enabled| Totals["buildPeriodTotals aggregates filtered people, including collapsed groups"]
  Table -->|toggle group| Collapse["CapacityTable updates local collapsedGroups and CapacityTableBody hides or shows group rows"]
  Table -->|Left or Right in table region| Scroll["CapacityTable scrolls the focused region horizontally"]
  Table -->|vertical table scroll| Sticky["Date headings stick at the top; enabled totals stick beneath them"]
  Table -->|zero capacity| NoCapacity["CapacityOverviewCells and TotalsCell render No capacity"]
  Table -->|eligible avatar| Sheet["usePersonScheduleDrawer → US-SCH-20"]
  View --> Controls["OverviewToolbar stays mounted even in Blocks mode and handles local state changes"]
  Controls -->|Horizon, Tentative or Has availability| View
  Controls -->|Cell display or Totals in measured mode| Table
```

The horizon covers the remainder of the company week and subsequent full weeks. Has availability and Totals start off. `buildPlanningCapacity` derives daily figures from confirmed planning data and company Today. `buildCapacityOverviewModel` groups the figures into the selected weeks and applies the availability filter. Horizon and Tentative changes recalculate those periods locally. Tentative toggles between all load and confirmed/completed load. Free capacity rounds down and overload rounds up to quarter days using eight hours per day. Overview access is a page-visibility setting. The page consumes the authorized, role-projected [planning read](../REFERENCE.md#planning-reads-and-writes). The Settings control sends a company setting write; the server checks Owner or Admin authority for this field and commits it through the [company settings path](../REFERENCE.md#company-setting-writes). The avatar path continues in [US-SCH-20](../scheduler/US-SCH-20-person-schedule-drawer.md).

**Code references:**

- [CompanyDateRoute](../../../apps/frontend/src/router.tsx#L96)
- [Planning read notice](../../../apps/frontend/src/data/planning/planningNotices.ts#L28)
- [router.tsx](../../../apps/frontend/src/router.tsx#L112)
- [OverviewToolbar](../../../apps/frontend/src/components/capacity-overview/OverviewToolbar.tsx#L24)
- [Overview access field](../../../apps/frontend/src/components/settings/SettingsSchedulingSection.tsx#L36)
- [Overview access write authority](../../../apps/backend/app/services/planning/handlers/settings_intent_service.ts#L40)
- [planningCapacity.ts](../../../apps/frontend/src/store/planningCapacity.ts#L24)
- [capacity.ts](../../../packages/shared/src/lib/capacity.ts#L182)
- [CapacityOverviewView.tsx](../../../apps/frontend/src/components/capacity-overview/CapacityOverviewView.tsx#L17)
- [capacityOverviewModel.ts](../../../apps/frontend/src/components/capacity-overview/capacityOverviewModel.ts#L69)
- [capacityOverviewModel.ts](../../../apps/frontend/src/components/capacity-overview/capacityOverviewModel.ts#L207)
- [CapacityOverviewTable.tsx](../../../apps/frontend/src/components/capacity-overview/CapacityOverviewTable.tsx#L47)
- [CapacityTable](../../../apps/frontend/src/components/capacity-overview/CapacityOverviewTableGrid.tsx#L239)
- [buildPeriodTotals](../../../apps/frontend/src/components/capacity-overview/capacityOverviewBar.ts#L103)
- [CapacityOverviewCells.tsx](../../../apps/frontend/src/components/capacity-overview/CapacityOverviewCells.tsx#L143)
- [capacityOverview.test.ts](../../../apps/frontend/src/components/capacity-overview/capacityOverview.test.ts#L254)
