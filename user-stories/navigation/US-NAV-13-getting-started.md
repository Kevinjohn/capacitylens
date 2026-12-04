# US-NAV-13 — Track first schedule progress

As an Owner, Admin, or Editor, I want visible first-schedule milestones so that I can prepare useful company planning data.

**Status:** Current

**Access:** Owner, Admin, Editor; Viewer does not see the Getting Started panel

**Entry:** Getting Started panel and its milestone links

**Documentation:** [Quick Start](../../docs-src/getting-started/quick-start.md)

**Source:** [GettingStarted.tsx](../../apps/frontend/src/components/GettingStarted.tsx)

## Acceptance criteria

- The **Getting started** card uses five milestones from the company’s active records. Progress requires a real active person, a non-Internal client, an active project for such a client, an active activity with valid links and a valid booking assigned to an active person. Incomplete milestones link to Resources (**Add someone to the schedule**), Clients (**Add a client**), Projects (**Add a project to the client**), Activities (**Add an Activity**) and Schedule (**Schedule the first piece of work**). Completed milestones are shown as done.
- **Hide checklist** and **Show checklist** collapse and expand the checklist detail while keeping its progress header. Schedule starts expanded, other pages start collapsed. Owners and Admins see **Dismiss**, which hides the card for everyone in the company; it always first asks **Do you really want to hide this forever?** (**Yes** / **No**). Once all five milestones are complete the card is not shown on any page; it can return if a completed milestone is undone and the company has never dismissed the card. Editors can use the card but have no **Dismiss**.
- **Retry** appears after a failed read. An initial failure can show 0/5 while no earlier data is available. **Show me around** starts the role-aware schedule tour when available. The [Help tour](US-NAV-16-help-and-role-tour.md) is also available independently of checklist progress.

## User flow

```mermaid
flowchart TD
  open["Open Getting started"] --> review["Review five milestones and unfinished links"]
  review --> toggle["Hide or show checklist detail; progress stays visible"]
  review -->|Unfinished person milestone| people["Open Resources"]
  review -->|Unfinished client milestone| client["Open Clients"]
  review -->|Unfinished project milestone| project["Open Projects"]
  review -->|Unfinished activity milestone| activity["Open Activities"]
  review -->|Unfinished scheduling milestone| schedule["Open Schedule"]
  open -->|Read fails| retry["Progress can show 0/5 on initial failure. Select Retry"]
  retry --> open
  review --> dismiss["Owner/Admin chooses Dismiss"]
  dismiss --> confirm{"Do you really want to hide this forever?"}
  confirm -->|No| review
  confirm -->|Yes, saved| hide["Hide the panel for the company"]
  confirm -->|Yes, save fails| fail["Show error; keep the panel"]
  review -->|all five complete| gone["Card is no longer shown"]
  review --> tour["Show me around starts the role-based tour"]
```

## Code flow

```mermaid
flowchart TD
  shell["AppShell renders GettingStarted for an active company with planning write permission outside View as member"] --> read["useCompanyDismissal reads planning.gettingStarted when present, falling back to a scoped Query keyed by planning revision"]
  read --> access{"Admitted web_effective, company scope and sensitive GET admit the session?"}
  access -->|refused| retry
  access -->|admitted| server["GettingStartedController.show verifies planning:read and reads company dismissal and active-data milestones in the actor transaction"]
  server -->|Dismissed or all milestones complete| hidden["Hide the checklist"]
  server -->|Incomplete| panel["Render progress; open by default on Schedule"]
  read -->|Revision changes| old["keepPreviousData retains prior milestones while the new key reads"]
  old --> access
  read -->|Read failed| retry["Show Retry. Use previous data or initial 0/5"]
  retry --> read
  panel -->|Show or hide| toggle["Store the one most recent path-tagged open choice"]
  panel -->|Unfinished step link| nav["FirstUseMilestones renders route from StepRow"]
  panel -->|Show me around| tour["useTourOperation starts the eligible tour"]
  panel -->|Eligible Owner or Admin chooses dismissal| dialog["Open AlertDialog before saving"]
  dialog -->|No| panel
  dialog -->|Yes| save["dismiss calls GettingStartedController.update"]
  save -->|Admitted company route and live Owner/Admin with planning:write| stored["GettingStartedService inserts the dismissal or keeps the existing one. The browser hides the card"]
  save -->|Failed| restore["Close confirmation, show error and keep checklist"]
```

**Code references:** [GettingStarted.tsx](../../apps/frontend/src/components/GettingStarted.tsx#L53) · [GettingStarted.tsx](../../apps/frontend/src/components/GettingStarted.tsx#L142) · [GettingStarted.tsx](../../apps/frontend/src/components/GettingStarted.tsx#L198) · [GettingStarted.tsx](../../apps/frontend/src/components/GettingStarted.tsx#L219) · [gettingStarted.ts](../../packages/shared/src/domain/gettingStarted.ts#L14) · [Getting Started route](../../apps/backend/start/routes/getting_started.ts#L12) · [getting_started_controller.ts](../../apps/backend/app/controllers/getting_started_controller.ts#L11) · [getting_started_service.ts](../../apps/backend/app/services/getting_started_service.ts#L32) · [GettingStarted.test.tsx](../../apps/frontend/src/components/GettingStarted.test.tsx#L231)
