# US-CAP-01 — Review four-, eight- or twelve-week capacity

As a company member, I want to compare available capacity across the selected weeks so that I can decide where upcoming work can fit.

**Status:** Current

**Access:** Owner and Admin by default; Overview access can add Editors or Everyone

**Entry:** Menu → Overview when company access allows it

**Documentation:** [overview.md](../../docs-src/using/overview.md)

**Source:** [CapacityOverviewView.tsx](../../apps/frontend/src/components/capacity-overview/CapacityOverviewView.tsx)

## Acceptance criteria

- The **Overview horizon** control offers 4 weeks, 8 weeks or 12 weeks, defaults to 4 weeks and returns to 4 weeks when the page is reopened; the first column runs from today to the end of the current week.
- **Ledger** and **Load curve** switch the cell display; Ledger is the default. Each shows the same capacity and remains accessible to assistive technology.
- **Tentative**, **Has availability** and **Totals** change the displayed demand, people or weekly summary; they default to on, off and off respectively.
- **Has availability** keeps people with at least a quarter day free in any displayed period and placeholders with positive demand. **Totals** combines the precise hours of people who pass the filter, including people in collapsed groups, before formatting.
- With disciplines enabled, people are grouped by discipline, and people without one appear under **Unassigned**; with disciplines off, people appear under **Overall**. Either fallback splits into **Studio** and **Supplementary** when an active Supplementary person exists. Every group can be collapsed.
- Active placeholders appear under **Unassigned demand** only when placeholders are enabled. External, archived and deleted resources are excluded.
- With Blocks scheduling input, the page shows **Overview needs measured capacity** instead of the table.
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
  Measured -->|Hours or Days| Table["Open four-week capacity in Ledger"]
  Table -->|change horizon or display controls| Result{"Any rows match the current view?"}
  Result -->|yes| Table
  Result -->|no| Empty["Show No people match this view."]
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
  Table -->|eligible avatar| Sheet["usePersonScheduleDrawer → US-SCH-20"]
```

The horizon covers the remainder of the company week and subsequent full weeks. Has availability and Totals start off. `buildPlanningCapacity` derives daily figures from confirmed planning data and company Today. `buildCapacityOverviewModel` groups the figures into the selected weeks and applies the availability filter. Horizon and Tentative changes recalculate those periods locally. Tentative toggles between all load and confirmed/completed load. Free capacity rounds down and overload rounds up to quarter days using eight hours per day. Overview access is a page-visibility setting. The avatar path continues in [US-SCH-20](../scheduler/US-SCH-20-person-schedule-drawer.md).

**Code references:**

- [CompanyDateRoute](../../apps/frontend/src/router.tsx#L101)
- [Planning read notice](../../apps/frontend/src/data/planning/planningNotices.ts#L27)
- [router.tsx](../../apps/frontend/src/router.tsx#L120)
- [planningCapacity.ts](../../apps/frontend/src/store/planningCapacity.ts#L24)
- [capacity.ts](../../packages/shared/src/lib/capacity.ts#L182)
- [CapacityOverviewView.tsx](../../apps/frontend/src/components/capacity-overview/CapacityOverviewView.tsx#L17)
- [capacityOverviewModel.ts](../../apps/frontend/src/components/capacity-overview/capacityOverviewModel.ts#L69)
- [capacityOverviewModel.ts](../../apps/frontend/src/components/capacity-overview/capacityOverviewModel.ts#L207)
- [CapacityOverviewTable.tsx](../../apps/frontend/src/components/capacity-overview/CapacityOverviewTable.tsx#L47)
- [CapacityOverviewTableGrid.tsx](../../apps/frontend/src/components/capacity-overview/CapacityOverviewTableGrid.tsx#L247)
- [capacityOverviewBar.ts](../../apps/frontend/src/components/capacity-overview/capacityOverviewBar.ts#L98)
- [CapacityOverviewCells.tsx](../../apps/frontend/src/components/capacity-overview/CapacityOverviewCells.tsx#L135)
- [capacityOverview.test.ts](../../apps/frontend/src/components/capacity-overview/capacityOverview.test.ts#L254)
