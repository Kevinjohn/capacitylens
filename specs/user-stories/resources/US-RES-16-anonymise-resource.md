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
- The action appears only for Owners and Admins, and only on a directly archived resource row.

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

## Code flow

```mermaid
flowchart TD
  ENTRY["ArchivedEntityView offers Anonymise for directly archived resources when resources:anonymise is granted"] --> CHOICE{"ConfirmDialog action"}
  CHOICE -->|Cancel| CLOSE["Close dialog. No request"]
  CHOICE -->|Anonymise| RUN["useExclusiveOperation → useLifecycleOperations.anonymise. Close dialog"]
  RUN -->|company left before dispatch| OUT["Skip dispatch or discard completion for the previous view"]
  RUN -->|same company| READY{"runResourceAnonymisation / runSuspendedReplacement can start?"}
  READY -->|Blocked by readiness or reload lock| STOP["Show notice. No request"]
  READY -->|Yes| POST["Suspend planning writes and POST resource anonymisation"]
  POST --> AUTH{"ResourceAnonymisationsController.store validates and calls AnonymisationService in the actor transaction"}
  AUTH -->|Confirmed refusal or missing row| REFUSE["Resume writes and show error"]
  AUTH -->|Authorized, scoped row found| SCRUB["anonymiseResources scrubs identity and notes, drops company recovery and history, writes audit and advances revision"]
  SCRUB --> DONE["Commit transaction then return 204"]
  DONE --> READ{"runSuspendedReplacement refreshPlanning with fresh true"}
  POST -->|No response, timeout or server error| READ
  READ -->|Current context and read succeeds| REFRESH["Resume writes. invalidateInactiveReads marks inactive queries stale. Warn if commit was uncertain"]
  READ -->|Current context and read fails| LOCK["Keep writes suspended and require a page reload before retry"]
  READ -->|Company or planning context departed| OUT
```

Owner and Admin can use this action with ordinary confirmation. The server also checks admitted membership, `resources:anonymise` and view-as-member refusal. It looks up a resource by company and id, so the endpoint can also scrub an active resource even though the UI entry is archive-only. The scrub replaces the name with a deterministic masked name and resets the job title. It clears the avatar URL and linked allocation and time-off notes, including soft-deleted dependent rows, and keeps the resource and its links. The same transaction discards the company’s restoration groups and planning history. A fresh read reconciles uncertainty. See [Archived records](../REFERENCE.md#archived-records) for the privileged projected rows that expose the browser action.

**Code references:** [queryClient.ts:217](../../../apps/frontend/src/api/queryClient.ts#L217) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L231) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L104) · [ArchivedEntitySection.tsx](../../../apps/frontend/src/components/common/ArchivedEntitySection.tsx#L279) · [useLifecycleOperations.ts](../../../apps/frontend/src/hooks/useLifecycleOperations.ts#L36) · [resourceAnonymisation.ts](../../../apps/frontend/src/store/resourceAnonymisation.ts#L26) · [suspendedReplacement.ts](../../../apps/frontend/src/store/suspendedReplacement.ts#L54) · [companyDataRequests.ts](../../../apps/frontend/src/data/companyDataRequests.ts#L107) · [anonymise.ts](../../../apps/backend/start/routes/anonymise.ts#L12) · [resource_anonymisations_controller.ts](../../../apps/backend/app/controllers/resource_anonymisations_controller.ts#L28) · [anonymisation_service.ts](../../../apps/backend/app/services/anonymisation_service.ts#L18) · [transitions.ts](../../../packages/shared/src/domain/lifecycle/transitions.ts#L90) · [anonymise.spec.ts](../../../apps/backend/tests/functional/anonymise.spec.ts#L215)
