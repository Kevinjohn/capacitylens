# US-ALL-03 — Duplicate an allocation

As an Editor, I want to duplicate an allocation so that I can reuse its resource, activity and dates without re-entering them.

**Status:** Current

**Access:** Editor, Admin or Owner

**Entry:** Schedule (`/`) → Work mode → work bar → Edit allocation → Duplicate on a non-series booking

**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)

**Source:** [AllocationDialog.tsx](../../../apps/frontend/src/components/scheduler/AllocationDialog.tsx)

## Acceptance criteria

- The Edit allocation dialog shows **Duplicate** only for an allocation that is not part of a repeating series.
- **Duplicate** submits a separate allocation from the form’s current values. A blank Note makes the copy without a note. An accepted copy closes the dialog and the original keeps its saved values.
- Duplicate validates the current form values, then resolves the current source. It fails if that source is missing. Invalid input or definite refusal creates no copy. If the response is uncertain, check the Schedule before trying again. Eligible Undo removes a created copy.
- A date outside the supported four-digit-year domain shows **Enter a valid date with a four-digit year.** and keeps the editor open.

## User flow

```mermaid
flowchart TD
  A["Open a non-series allocation and optionally adjust the values"] -->|Duplicate| B{"Draft and first placement valid?"}
  A -->|Cancel| Closed["Close without asking for a copy"]
  B -->|no| Field["Read the form error, correct the draft and retry"]
  B -->|yes| Send["Request a separate booking"]
  Send -->|write blocked locally| Blocked["The form stays open without a save advisory"]
  Send -->|accepted| Done["Dialog closes and the copy appears"]
  Send -->|missing source or refusal| Error["Read the error; no copy was made"]
  Send -->|unconfirmed| Unknown["Check whether the copy exists before trying again"]
  Done -->|follow-up read fails| Refresh["Read error remains until a successful refresh"]
```

## Code flow

```mermaid
flowchart TD
  Edit["AllocationFooter offers Duplicate for a writable non-series allocation"] --> Check["createAllocationIntents validates duplicate draft and new placement"]
  Check -->|invalid| Field["Field error; keep draft"]
  Check -->|valid| Prepare["duplicateAllocation checks local read-only access"]
  Prepare -->|read-only| Blocked["Keep form open without an advisory or request"]
  Prepare -->|write access| Resolve["Resolve current owned source"]
  Resolve -->|missing| Error["Form error; no request"]
  Resolve -->|found| Dup["buildAllocationDuplicate compares captured draft to current copy fields"]
  Dup --> Send["sendPlanningIntent checks readiness"]
  Send -->|local readiness error| Error
  Send -->|ready and copy fields match| Copy["AllocationIntentService.duplicate copies the source with proposed dates and clears seriesId"]
  Send -->|ready and copy fields changed| Create["Send allocation.create; pending overlay can draw a new bar"]
  Copy --> Write["Server validates create placement in the shared write"]
  Create --> Write
  Write -->|accepted receipt| Close["Close and show any save advisory"]
  Write -->|refused or unconfirmed| Report["Report form error; shared write flow owns recovery"]
```

Duplicate skips the Save opening-draft check. A date-only edit can still use the dedicated `allocation.duplicate` intent, which has no pending visual overlay. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers the distinct receipt and refresh outcomes.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [AllocationFooter.tsx](../../../apps/frontend/src/components/scheduler/AllocationFooter.tsx#L38)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L241)
- [allocationSlice.ts](../../../apps/frontend/src/store/slices/allocationSlice.ts#L119)
- [planningIntents.ts](../../../apps/frontend/src/data/planning/planningIntents.ts#L144)
- [allocation_intent_service.ts](../../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L124)
- [entity_write_service.ts](../../../apps/backend/app/services/planning/entity_write_service.ts#L141)
- [http_contract.spec.ts](../../../apps/backend/tests/functional/planning/http_contract.spec.ts#L582)
