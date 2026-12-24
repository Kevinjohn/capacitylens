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
- In Ledger, **No capacity** distinguishes a week without working hours from one that is fully booked. Excess bookings remain visible. Totals replace the percentage with **No capacity** when there are no working hours. In measured mode the legend sits beside the toolbar filters and follows the Totals and Tentative controls. Free capacity rounds down and overload rounds up to a quarter day, at eight hours per day.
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
