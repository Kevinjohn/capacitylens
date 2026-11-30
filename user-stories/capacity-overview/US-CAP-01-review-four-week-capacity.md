# US-CAP-01 — Review four-, eight- or twelve-week capacity

As a company member, I want to compare available capacity across the selected weeks so that I can decide where upcoming work can fit.

**Status:** Current

**Access:** Owner and Admin by default; Overview access can add Editors or Everyone

**Entry:** Overview page

**Documentation:** [overview.md](../../docs-src/using/overview.md)

**Source:** [CapacityOverviewView.tsx](../../apps/frontend/src/components/capacity-overview/CapacityOverviewView.tsx)

## Acceptance criteria

- The **Overview horizon** control offers 4 weeks, 8 weeks or 12 weeks, defaults to 4 weeks and returns to 4 weeks when the page is reopened; the first column runs from today to the end of the current week.
- **Ledger** and **Load curve** switch the cell display; each shows the same capacity and remains accessible to assistive technology.
- **Tentative**, **Has availability** and **Totals** change the displayed demand, people or weekly summary; they default to on, off and off respectively.
- With disciplines enabled, people are grouped by discipline, and people without one appear under **Unassigned**; with disciplines off, people appear under **Overall**. Either fallback splits into **Studio** and **Supplementary** when an active Supplementary person exists. Every group can be collapsed.
- Active placeholders appear under **Unassigned demand** only when placeholders are enabled. External, archived and deleted resources are excluded.
- With Blocks scheduling input, the page shows **Overview needs measured capacity** instead of the table.
- Owners and Admins set Settings → **Overview access** to Admins, Admins & Editors or Everyone; the default is Admins. Owners and Admins always have access.

## User flow

```mermaid
flowchart TD
  A["Member opens Overview"] --> Gate{"Overview access granted?"}
  Gate -->|denied| Schedule["Return to Schedule"]
  Gate -->|allowed| Measured{"Measured scheduling input?"}
  Measured -->|Blocks| Explanation["Show Overview needs measured capacity"]
  Measured -->|Hours or Days| Table["Display capacity by week"]
  Table -->|change horizon or display controls| Result{"Any rows match the current view?"}
  Result -->|yes| Table
  Result -->|no| Empty["Show No people match this view."]
  Table -->|select an eligible avatar| Drawer["Open the resource schedule"]
```

## Code flow

```mermaid
flowchart TD
  Route["Overview link or /overview enters CapacityOverviewRoute"] --> Access{"resolveCapacityOverviewAccessDecision"}
  Access -->|pending| Loading["Show loading"]
  Access -->|denied| Schedule["Redirect to Schedule with replacement"]
  Access -->|allowed| Date["CompanyDateRoute waits for date"]
  Date -->|pending| Loading
  Date -->|read failed and no date| Wait["Wait for successful planning refresh"]
  Date -->|date ready| View["CapacityOverviewView initializes 4 weeks, Ledger and Tentative on"]
  Read["buildPlanningCapacity → buildCapacitySection derives tracked horizon from confirmed rows and company Today"] --> View
  View --> Model["buildCapacityOverviewModel builds selected periods from company Today and week start"]
  Model -->|Blocks mode| Alert["CapacityOverviewTable keeps toolbar and renders explanatory alert"]
  Model -->|measured| Periods["calculatePeriod sums daily free, over and tentative hours, then rounds"]
  Periods --> Filter["applyAvailabilityFilter checks minimum free time or positive placeholder demand"]
  Filter -->|empty| Empty["CapacityTable shows No people match this view."]
  Filter -->|rows remain| Table["CapacityTable renders Ledger or Load curve, with independent collapse"]
  Table -->|Totals enabled| Totals["Sum precise filtered people hours before rounding; collapsed groups still count"]
  Table -->|avatar| Sheet["usePersonScheduleDrawer opens resource schedule"]
```

The horizon covers the remainder of the company week and subsequent full weeks. Has availability and Totals start off. Horizon changes aggregate existing figures locally. Tentative toggles between all load and confirmed/completed load. Free capacity rounds down and overload rounds up to quarter days using eight hours per day. Overview access is a page-visibility setting. The avatar path continues in [US-SCH-20](../scheduler/US-SCH-20-person-schedule-drawer.md).

**Code references:**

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
