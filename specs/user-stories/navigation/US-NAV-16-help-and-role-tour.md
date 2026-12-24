# US-NAV-16 — Find help and a role-based tour

As a company member, I want help and guidance suited to my role so that I can learn relevant controls.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer

**Entry:** Help sidebar link; Help view tour, orientation and Diagnostics controls

**Documentation:** [Help](../../docs/using/help.md); [Roles And Permissions](../../docs/getting-started/roles-and-permissions.md)

**Source:** [HelpView.tsx](../../../apps/frontend/src/components/HelpView.tsx); [AppSidebar.tsx](../../../apps/frontend/src/components/AppSidebar.tsx)

## Acceptance criteria

- The sidebar **Help** link opens Help, which offers **Show tour**, a **How CapacityLens works** button and a **Browse the user guides** link. **Show tour** opens the Schedule and steps through guidance for the active role; a step whose control is not on screen appears centred; the mounted launcher is disabled while its own tour operation is busy or its permission status is unresolved. It accepts resolved or not-applicable permission. If another launcher is available during an active tour, it reuses the running tour promise. **How CapacityLens works** reopens the product orientation. Owners and Admins with resolved Diagnostics access also see a **Diagnostics** link with a line saying what it is for.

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
