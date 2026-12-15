# US-NAV-16 — Find help and a role-based tour

As a company member, I want help and guidance suited to my role so that I can learn relevant controls.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Help sidebar link; Help view tour, orientation and Diagnostics controls

**Documentation:** [Help](../../docs/using/help.md); [Roles And Permissions](../../docs/getting-started/roles-and-permissions.md)

**Source:** [HelpView.tsx](../../../apps/frontend/src/components/HelpView.tsx); [AppSidebar.tsx](../../../apps/frontend/src/components/AppSidebar.tsx)

## Acceptance criteria

- The sidebar **Help** link opens Help, which offers **Show tour**, a **How CapacityLens works** button and a **Browse the user guides** link. **Show tour** opens the Schedule and steps through guidance for the active role; the mounted launcher is disabled while its own tour operation is busy or its permission status is unresolved. It accepts resolved or not-applicable permission. If another launcher is available during an active tour, it reuses the running tour promise. **How CapacityLens works** reopens the product orientation. Owners and Admins with resolved Diagnostics access also see a **Diagnostics** link with a line saying what it is for.

## User flow

```mermaid
flowchart TD
  human1["Open Help from navigation"]
  human2["Read help entry"]
  human3["Select Show tour"]
  human4["Role-based schedule tour begins"]
  human5["Select How CapacityLens works"]
  human6["Product orientation reopens"]
  human7["Owner or Admin with resolved access selects Diagnostics"]
  human8["Diagnostics opens"]
  human1 --> human2
  human2 --> human3
  human3 --> human4
  human3 -->|Launch fails| ERROR["Read the error and try again"]
  human4 --> ACTION["Use Next, Back or Done"]
  human2 --> GUIDES["Browse the user guides"]
  human2 --> human5
  human5 --> human6
  human2 --> human7
  human7 --> human8
```

## Code flow

```mermaid
flowchart TD
  route["Help link opens HelpView"] --> tour["HelpView reads useTourOperation"]
  tour --> availability{"Permission resolved or not applicable, and this launcher idle?"}
  availability -->|no| disabled["Show tour control stays disabled"]
  availability -->|yes and selected| start["showTour marks busy and calls startTour with current role"]
  start --> run["Reuse an active tour or runTour navigates to Schedule before importing driver.js"]
  run -->|launch| driver["driver uses buildRoleTour, waits for specified anchors and shows Next, Back and Done"]
  driver -->|Anchor absent| CENTER["Driver can show a centred popover without opening a form"]
  CENTER --> destroyed
  driver --> destroyed["Tour closes and driver-active clears; startTour resolves"]
  run -->|rejection| notice["showTour sets an error notice"]
  destroyed --> release["finally clears this launcher’s in-flight flag and busy state"]
  notice --> release
  route --> orientation["Orientation button calls Outlet context showOrientation"]
  route --> guides["User guides link opens the documentation"]
  route -->|diagnostics decision allowed| diag["HelpView renders Diagnostics link"]
```

**Code references:** [tourSteps.ts:47](../../../apps/frontend/src/lib/tourSteps.ts#L47) · [Tour anchor handling](../../../apps/frontend/src/lib/tour.ts#L1) · [Diagnostics permission](../../../apps/frontend/src/components/diagnostics/useDiagnosticsAccessDecision.ts#L9) · [HelpView.tsx:16](../../../apps/frontend/src/components/HelpView.tsx#L16) · [useTourOperation.ts:8](../../../apps/frontend/src/hooks/useTourOperation.ts#L8) · [tour.ts:70](../../../apps/frontend/src/lib/tour.ts#L70) · [router.tsx:196](../../../apps/frontend/src/router.tsx#L196)
