# US-ALL-06 — Change an allocation's assignee

As an Editor, I want to change an allocation’s assignee so that work can move to the resource who will do it.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`) → Work mode → work bar → Edit allocation → Assignee

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx)

## Acceptance criteria

| Field    | Control | Required/default/conditions                                                                                                                                                                                                                                                                                                                                                                  |
| -------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assignee | Select  | Required; prefilled with the current resource. Offers active resources of enabled kinds plus the current assignee even when their kind is hidden. Choosing a bound placeholder fixes Project and clears Activity. Other choices leave the current Project and Activity selected, subject to validation on Save. The other edit fields remain as described in [US-ALL-02](US-ALL-02-edit.md). |

- An external assignee has no **Hours / day** field and saves zero hours. Moving work to a person can require a valid workload for the scheduling mode.
- **Ignore working days** can skip the working-day check for the new assignee. Time off and company closures still limit the start, and every scheduled day must fall inside the availability dates.

## User flow

```mermaid
flowchart TD
  A["Open the allocation and choose another Assignee"] -->|Save| Check{"Draft current and start eligible?"}
  A -->|Cancel| Keep["Discard the unsent change"]
  Check -->|stale| Reopen["Reopen to edit current values"]
  Check -->|invalid| Field["Correct placement or assignment"]
  Check -->|eligible| Pending["Show proposed booking on the destination row while pending"]
  Pending -->|accepted| Saved["Booking moves to the destination"]
  Pending -->|refused| Error["Read the error and keep the draft"]
  Pending -->|unconfirmed| Unknown["Check whether the assignee changed"]
  Saved -->|follow-up read fails| Refresh["See read error until a successful refresh"]
```
