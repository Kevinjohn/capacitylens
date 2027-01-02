# US-TEAM-19 — Review company activity

As an Owner, I want to see who changed access or updated the schedule and when, so that I can follow up with the right person.

**Status:** Current
**Access:** Active company Owner outside View as member.
**Entry:** Team & access → Audit log
**Documentation:** [Review company activity](../../docs/using/team-access.md#review-company-activity)
**Source:** [TeamAccessView.tsx](../../../apps/frontend/src/components/team/TeamAccessView.tsx) · [CompanyAuditLog.tsx](../../../apps/frontend/src/components/team/CompanyAuditLog.tsx)
**Coverage:** [Owner journey](../../../e2e/audit-log.auth.spec.ts) · [Reader permissions and pagination](../../../apps/backend/tests/functional/company_audit_events.spec.ts)

## Acceptance criteria

- Opening **Audit log** loads the newest 25 visible events for this company. **When** shows the local date and time, **Who** identifies the actor when available and **Activity** describes the change. The log is read-only and explains the 365-day retention period.
- A role change can name the affected member. A planning change can identify the kind of work affected without naming an individual booking. Unavailable names have a neutral fallback. The list excludes personal credential changes, account recovery and raw event details.
- **Load older activity** appends up to 25 older events and disappears after the final page. Entries with the same timestamp appear once each. An empty list has its own message.
- **Try again** retries a failed read. A temporary failure loading older entries leaves the current rows in place. Switching companies or losing access clears the previous view, including results that arrive late.

## User flow

```mermaid
flowchart TD
  team["Open Team & access"] --> allowed{"Owner outside View as member?"}
  allowed -->|No| hidden["Audit log is unavailable"]
  allowed -->|Yes| open["Select Audit log"]
  open --> read{"Load activity"}
  read -->|No entries| empty["See the empty message"]
  read -->|Success| list["Review when, who and activity"]
  list -->|More entries| older["Load older activity"]
  older --> read
  read -->|Temporary failure| retry["Keep any loaded rows and select Try again"]
  retry --> read
  list -->|Company or access changes| clear["Leave the previous log"]
```

## Code flow

```mermaid
flowchart TD
  team["TeamAccessView checks audit:read and View as member"] -->|Allowed and selected| panel["CompanyAuditLog requests a page"]
  team -->|Unavailable| hidden["Do not mount the reader"]
  panel --> route["GET audit-events checks session, company and sensitive access"]
  route -->|Denied| deny["Return no company activity"]
  route --> controller["CompanyAuditEventsController.index validates the request"]
  controller --> actor["CurrentActorService.withActor verifies the sign-in"]
  actor --> service["CompanyAuditEventService.list checks live audit:read"]
  service -->|Denied| deny
  service -->|Allowed| query["Filter audit_events by scope and visible actions before paging"]
  query --> names["Resolve available names inside this company"]
  names --> page["Return items and nextCursor"]
  page -->|Still current| render["Show activity or the empty state"]
  page -->|Context changed| ignore["Discard the response"]
  render -->|Load older activity| panel
  panel -->|Temporary failure| retry["Offer Try again"]
  retry --> panel
```

**Code references**

- [Management panels](../../../apps/frontend/src/components/team/TeamAccessView.tsx) and [reader](../../../apps/frontend/src/components/team/CompanyAuditLog.tsx)
- [Company routes](../../../apps/backend/start/routes/membership.ts) and [controller](../../../apps/backend/app/controllers/company_audit_events_controller.ts)
- [Current actor](../../../apps/backend/app/services/auth/current_actor_service.ts), [live permission check](../../../apps/backend/app/services/auth/authorization_service.ts) and [event query](../../../apps/backend/app/services/company_audit_event_service.ts)
