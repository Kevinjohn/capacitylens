# US-RES-16 — Anonymise an archived resource

As an Owner or Admin, I want to anonymise an archived resource so that identifying details and dependent notes are removed while its planning links remain.

**Status:** Current
**Access:** Owner and Admin
**Entry:** Resources screen → Archived → Anonymise
**Documentation:** [Resources guide](../../docs/using/resources.md#archive-someone-who-leaves)
**Source:** [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx) · [DECISIONS.md](../../decisions.md)

## Acceptance criteria

- Selecting **Anonymise** opens **Anonymise resource?** (“Anonymise {name} and remove their personal details? This cannot be undone.”) with **Anonymise** and **Cancel**; no password is requested.
- **Cancel** leaves the resource unchanged. **Anonymise** replaces the name with **Removed person #{id tag}** and the role with **Removed resource**, clears the avatar and notes on its allocations and time off, while keeping the resource and its links.
- The action appears only for Owners and Admins, and only on a directly archived resource row. The API also accepts an active resource.

## User flow

```mermaid
flowchart TD
  A["Resources screen → archived resource"] --> B["Select Anonymise"] --> C["Confirm anonymisation"]
  C -->|Cancel| A
  C -->|Anonymise| QUEUE["Confirmation closes while the action runs"]
  QUEUE -->|Confirmed and current data loaded| D["Identity and dependent notes are removed; planning links remain"]
  QUEUE -->|Refused| REFUSE["A notice explains the refusal"]
  QUEUE -->|Response uncertain but current data loaded| CHECK["A warning asks you to check the current data"]
  QUEUE -->|Current data could not be loaded| RELOAD["Reload the page before trying again"]
  QUEUE -->|Company or planning context changed| OUT["Previous context completion is discarded"]
```
