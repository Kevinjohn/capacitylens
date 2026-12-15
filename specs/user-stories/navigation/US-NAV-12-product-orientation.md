# US-NAV-12 — Understand the product at entry

As a company member, I want concise product guidance when I enter so that I can understand the schedule without being blocked.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Automatically shown orientation; Help → How CapacityLens works

**Documentation:** [What Is Capacitylens](../../docs/getting-started/what-is-capacitylens.md)

**Source:** [ProductOrientation.tsx](../../../apps/frontend/src/components/ProductOrientation.tsx); [useProductOrientation.ts](../../../apps/frontend/src/components/useProductOrientation.ts); [HelpView.tsx](../../../apps/frontend/src/components/HelpView.tsx)

## Acceptance criteria

- Guidance explains how to read a person’s row, spot a scheduling conflict and use **Show filters** on Schedule.
- The guidance sits in a compact surface with a clear heading, concise explanatory lines and a visible **Got it** action; it does not add nested cards to Schedule.
- Eligible users see non-blocking guidance, and the heading receives focus on entry. Changing to a different eligible scope can remount and focus the guidance again. In a company scope, the planning snapshot's dismissal for the signed-in person and company and the browser's versioned preference can each hide guidance, including while viewing as a member. **Got it** hides the guidance immediately and saves the browser preference. Outside View as member it also saves the company dismissal on the server; if that write fails, this browser stays hidden and shows an error because the person's other browsers may still show guidance. In no-company scope or View as member, the dismissal write is browser-local, though an existing server dismissal can still hide the company guidance in View as member. The current mount remembers dismissal when storage is unavailable. A version bump changes the local preference key but does not resurface guidance in a company where the server dismissal remains set. **How CapacityLens works** on Help reopens and focuses the guidance, and dismissal attempts to restore focus when that Help button still exists in the same scope.

## User flow

```mermaid
flowchart TD
  enter["Enter an eligible company or Account page"] --> state["Use the browser preference and, when planning state matches, this person's saved company dismissal"]
  state -->|Neither dismissed| show["Product orientation appears and focuses its heading"]
  state -->|Either dismissal applies| hidden["Keep guidance hidden"]
  show -->|Got it| dismiss["Hide guidance and save the browser preference"]
  dismiss -->|Company scope outside View as member| shared["Also save dismissal for this person and company"]
  shared -->|Server write fails| failed["Keep hidden here; show that it was not saved for other browsers"]
  dismiss -->|No company or View as member| localOnly["Write locally; an existing server dismissal can still apply in View as member"]
  show -->|Help → How CapacityLens works| reopen["Reopen and focus the guidance"]
  hidden -->|Help → How CapacityLens works| reopen
```

## Code flow

```mermaid
flowchart TD
  shell["AppShell calls useProductOrientation with user and company IDs"] --> subject["resolveProductOrientationSubject selects the identity"]
  subject --> scope["Hook combines versioned browser preference with the planning snapshot's company dismissal when actor and company match"]
  scope -->|Not dismissed| render["ProductOrientation renders the guidance"]
  scope -->|Dismissed| hidden["Keep guidance hidden"]
  help["HelpView offers How CapacityLens works"] --> show["Outlet showOrientation makes it visible and records the triggering button"]
  show --> render
  render -->|Initial mount, scope remount or explicit request| focus["ProductOrientation scrolls to and focuses its heading"]
  render -->|Got it| dismiss["Write versioned browser preference and hide for the current mount"]
  dismiss -->|Company and signed-in actor, not View as member| server["gettingStartedApi.dismissOrientation sends PUT /api/v1/companies/:companyId/orientation"]
  server --> controller["ProductOrientationController.update uses withActor and checks planning:read"]
  controller --> store["GettingStartedService.dismissOrientation inserts once for this actor and company"]
  server -->|Failure| error["Keep hidden in this browser and show that the shared dismissal was not saved"]
  dismiss -->|No company or View as member| local["Keep dismissal browser-local"]
  dismiss --> restore["Try to focus the still-available Help button recorded for the same scope"]
```

**Code references:** [AppShell.tsx](../../../apps/frontend/src/components/AppShell.tsx#L78) · [AppShell.tsx](../../../apps/frontend/src/components/AppShell.tsx#L175) · [useProductOrientation.ts](../../../apps/frontend/src/components/useProductOrientation.ts#L10) · [ProductOrientation.tsx](../../../apps/frontend/src/components/ProductOrientation.tsx#L17) · [HelpView.tsx](../../../apps/frontend/src/components/HelpView.tsx#L34) · [productOrientation.ts](../../../apps/frontend/src/lib/productOrientation.ts#L9) · [planning_service.ts](../../../apps/backend/app/services/planning_service.ts#L196) · [planningCache.ts](../../../apps/frontend/src/data/planning/planningCache.ts#L204) · [gettingStartedApi.dismissOrientation](../../../apps/frontend/src/account/gettingStartedApi.ts#L65) · [Getting Started route](../../../apps/backend/start/routes/getting_started.ts#L13) · [product_orientation_controller.ts](../../../apps/backend/app/controllers/product_orientation_controller.ts#L28) · [getting_started_service.ts](../../../apps/backend/app/services/getting_started_service.ts#L63) · [AppShell.productOrientation.test.tsx](../../../apps/frontend/src/components/AppShell.productOrientation.test.tsx#L123) · [AppShell.productOrientation.test.tsx](../../../apps/frontend/src/components/AppShell.productOrientation.test.tsx#L151)
