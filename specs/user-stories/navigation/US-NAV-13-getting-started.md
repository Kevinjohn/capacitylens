# US-NAV-13 — Track first schedule progress

As an Owner, Admin, or Editor, I want visible first-schedule milestones so that I can prepare useful company planning data.

**Status:** Current

**Access:** Owner, Admin, Editor; Viewer does not see the Getting Started panel

**Entry:** Getting Started panel and its milestone links

**Documentation:** [Quick Start](../../docs/getting-started/quick-start.md)

**Source:** [GettingStarted.tsx](../../../apps/frontend/src/components/GettingStarted.tsx)

## Acceptance criteria

- **Make a first booking** is the required milestone, tracked by a real active person, active activity and valid booking assigned to that person. An Internal activity lets someone start without a client. Client and project setup is optional and does not hold first-booking completion open.
- Incomplete first-booking steps link to Resources (**Add someone to the schedule**), Activities (**Add an Activity**) and Schedule (**Schedule the first piece of work**). Optional client work links to Clients (**Add a client**) and Projects (**Add a project to the client**). **Show me around** starts the optional tour.
- An Owner or Admin with access to manage members can choose **Explore with example data** while the company is eligible. Before adding, a confirmation explains that the fictional people, client, project and bookings become ordinary editable company records. The same eligibility and replacement action are used in Settings.
- **Hide checklist** and **Show checklist** collapse and expand the checklist detail while keeping its progress header. Schedule starts expanded, other pages start collapsed. Owners and Admins see **Dismiss**, which hides the panel for everyone in the company; it always first asks **Hide this checklist for everyone?** (**Yes** / **No**). After a first booking the panel is not shown; it can return if the booking milestone is undone and the company has never dismissed the panel. Editors can use the panel but have no **Dismiss**.
- When a first booking is completed during the current visit on Schedule, show the dismissible **Your first booking is on the Schedule** info toast if no other notice is present. It dismisses automatically after four seconds or when closed. Existing bookings do not replay this feedback. Adding example data uses its own confirmation and does not trigger first-booking feedback.
- The checklist stays hidden while the planning summary is unavailable and during View as member. A failed planning read follows [planning read recovery](US-NAV-04-persist-error-banner.md). **Show me around** starts the role-aware schedule tour when available. The [Help tour](US-NAV-16-help-and-role-tour.md) is also available independently of checklist progress.

## User flow

```mermaid
flowchart TD
  open["Open Getting started"] --> review["Review first-booking progress and optional client work"]
  review --> toggle["Hide or show checklist detail; progress stays visible"]
  review -->|Unfinished person milestone| people["Open Resources"]
  review -->|Optional client setup| client["Open Clients"]
  review -->|Optional project setup| project["Open Projects"]
  review -->|Unfinished activity milestone| activity["Open Activities"]
  review -->|Unfinished scheduling milestone| schedule["Open Schedule"]
  open -->|Planning read fails| recover["Follow the planning error banner; checklist is hidden without a summary"]
  review --> dismiss["Owner/Admin chooses Dismiss"]
  dismiss --> confirm{"Hide this checklist for everyone?"}
  confirm -->|No| review
  confirm -->|Yes, saved| hide["Hide the panel for the company"]
  confirm -->|Yes, save fails| fail["Show error; keep the panel"]
  review -->|First booking complete| gone["Panel is no longer shown"]
  schedule -->|First booking completed during this visit and no notice is present| feedback["See Your first booking is on the Schedule toast; close it or let it dismiss"]
  review -->|Eligible and confirmed| example["Add editable example data through the Settings action"]
  review --> tour["Show me around starts the role-based tour"]
```
