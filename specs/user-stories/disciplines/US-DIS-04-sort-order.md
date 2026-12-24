# US-DIS-04 — Disciplines use a predictable order on each surface

As an Editor, I want disciplines ordered for easy browsing so that the management, grouping and pickers each have a predictable order.

**Status:** Current
**Access:** Viewer, Editor, Admin or Owner
**Entry:** Disciplines list, Schedule and Overview groups, Schedule filter and Resources form
**Documentation:** [Guide](../../docs/using/disciplines.md)
**Source:** [DisciplineList.tsx](../../../apps/frontend/src/components/disciplines/DisciplineList.tsx) · [selectors.ts](../../../apps/frontend/src/store/selectors.ts)

## Acceptance criteria

- The [Disciplines management list](US-DIS-05-browse-disciplines.md) is ordered by name.
- Add discipline has no Sort order field. The server assigns a new discipline order zero in an empty company and otherwise one past the highest order in the write snapshot, including retained deleted disciplines.
- Schedule and Overview groups and the Schedule discipline filter use stored order where available. The filter can include disciplines with no visible Schedule row. The Resources form lists disciplines in the order of the active company records it receives.

## User flow

```mermaid
flowchart TD
  List["Open Disciplines while Use disciplines is enabled"] --> Alphabetical["Browse disciplines in name order"]
  Schedule["Inspect Schedule or Overview discipline groups"] --> Stored["Browse eligible groups by stored order"]
  Filter["Open the Schedule discipline filter"] --> Stored
  Resources["Open the Resources form discipline picker"] --> Choices["See choices in received order"]
  Add["Add a discipline"] --> Assigned["Save assigns its stored order automatically"]
```
