# US-RES-05 — Set a resource's working days

As an Editor, I want to set a person’s working days so that the schedule calculates capacity correctly.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Resources screen → Add resource or person row → Edit → Working days
**Documentation:** [Guide](../../docs/using/resources.md)
**Source:** [ResourceForm.tsx](../../../apps/frontend/src/components/resources/ResourceForm.tsx) · [ResourceAvailabilityFields.tsx](../../../apps/frontend/src/components/resources/ResourceAvailabilityFields.tsx)

## Acceptance criteria

| Field        | Control        | Required/default/conditions                                                                                                                                                                                             |
| ------------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Working days | Weekday picker | People only. One radio choice per day: Full day, Half day or Not working. New person defaults to weekdays Full day and weekends Not working. Edits prefill saved choices. At least one day must be Full day or Half day |

- **Save** retains valid values; invalid values keep the form open with an error.
- A regular allocation uses no hours on a weekday that is no longer worked, and a day reduced to Half day can go over capacity. A person whose working days do not overlap the company’s has no working days.

## User flow

```mermaid
flowchart TD
  A["Resources screen"] --> B["Add resource or edit a person"] --> C["Set each weekday Full day, Half day or Not working"] --> D["Save"]
  C -->|Cancel| Z["Close the form"]
  D -->|acknowledged| E["Acknowledged pattern changes effective capacity; existing allocations remain"]
  D -->|invalid fields, including all days Not working| F["Correct the marked fields"]
  D -->|Refused or unconfirmed| ERR["Open draft shows the error. Check planning status before retrying"]
  D -->|Cancel while saving| Z
  D -->|stale opening row| Reopen["Reopen on the latest row"]
  D -->|unchanged edit| Z
  D -->|create blocked| Hold["Keep the form open"]
```
