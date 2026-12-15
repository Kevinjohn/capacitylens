# US-ALL-09 — Create repeating weekly or monthly allocations

As an Editor, I want to create linked repeating allocations so that a repeating work pattern can be planned in one step.

**Status:** Current
**Access:** Editor, Admin or Owner
**Entry:** Schedule (`/`) → Work mode → New allocation → Repeat
**Documentation:** [schedule-work.md](../../docs/using/schedule-work.md)
**Source:** [AllocationScheduleFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx), [allocationDialogDraft.ts](../../../apps/frontend/src/components/scheduler/allocationDialogDraft.ts)

## Acceptance criteria

Dates outside the supported four-digit-year domain show **Enter a valid date with a four-digit year.** and keep the allocation editor open.

| Field        | Control    | Required/default/conditions                                                                                                                                                                                                                           |
| ------------ | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repeat       | Select     | Create only; defaults to Doesn’t repeat; Weekly, Every 2 weeks, Every 3 weeks, Every 4 weeks or Monthly                                                                                                                                               |
| Repeat until | Date input | Required when repeating; suggested as the end of the second calendar month after Start; from the later of Today and Start through at most six calendar months after Start, within the supported date range. Must allow at least one later occurrence. |

- With a resource, activity, effective working week and valid compatible draft/span, the form previews **Creates {count} linked allocations through {repeatUntil}. Last start: {lastStart}.**
- Save separately validates first placement. A returned advisory can report counts of written occurrences that exceed capacity, overlap time off or start on non-working days. Later occurrences may start on non-working days or overlap time off or closures, including at their start. Ordinary span and reference validation still applies.
- Save creates the previewed occurrences as one undoable action; each occurrence remains separately editable.

## User flow

```mermaid
flowchart TD
  Form["Open New allocation and choose a pattern and Repeat until"] -->|Cancel| Closed["Discard the unsent draft"]
  Form -->|valid compatible draft| Preview["Review count and last start"]
  Form -->|invalid values| Field["Correct the repeat fields"]
  Preview -->|Save| Placement{"First start eligible?"}
  Placement -->|no| Field
  Placement -->|yes| Write["Request all occurrences together"]
  Write -->|write blocked locally| Blocked["The form stays open without a save advisory"]
  Write -->|accepted| Saved["See the linked bookings and any advisory"]
  Write -->|refused| Error["Read the error; keep the draft"]
  Write -->|unconfirmed| Unknown["Check whether the series was created"]
  Saved -->|Required fallback read fails| Refresh["See read error until a successful refresh"]
```

## Code flow

```mermaid
flowchart TD
  Form["buildRepeatExpansion previews a valid compatible create draft"] --> Save["createAllocationIntents validates cutoff and first placement"]
  Form -->|Cancel| Discard["Close without submitting"]
  Save -->|invalid| Field["Field error, draft remains"]
  Save -->|valid| Ready["addRepeatedAllocation checks local read-only access"]
  Ready -->|read-only| Blocked["Keep form open without an advisory or request"]
  Ready -->|write access| Prepare["Build allocation.createGroup and check sender readiness"]
  Prepare -->|local refusal| LocalError["Form error, no request"]
  Prepare -->|ready| Send["Send first allocation and repeat in allocation.createGroup"]
  Send --> Wait["No single-allocation visual overlay for createGroup"]
  Send --> Commit["commit checks live write access, identity and base revision"]
  Commit --> First["AllocationIntentService.createGroup mints series ID; writeRepeat writes first row with create checks"]
  First --> Later["Expand repeat; mint later IDs and write with permissiveRepeatStart in same transaction"]
  Later -->|committed receipt| Reconcile["acceptReceipt reconciles rows and history through the shared receipt fast path or fallback read"]
  Reconcile --> Done["Close, then show any advisory for the whole written group"]
  First -->|known refusal| Error
  Later -->|known refusal| Error
  Commit -->|known refusal| Error["Form error; transaction rolls back and stale refusal refreshes"]
  Commit -->|lost or invalid reply| Unknown["Canonical read may contain batch; reset history without replay"]
```

Client validation reports an invalid cutoff before a request. The server can still refuse a valid client draft, for example when the company revision changed. The client mints the first ID. The server assigns the series and later IDs. Eligible Undo deletes the recorded group and Redo restores it. [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers accepted and unconfirmed outcomes, including a receipt followed by a failed read.

**Code references:**

- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)

- [AllocationScheduleFields.tsx](../../../apps/frontend/src/components/scheduler/AllocationScheduleFields.tsx#L202)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L161)
- [allocationSubmit.ts](../../../apps/frontend/src/components/scheduler/allocationSubmit.ts#L187)
- [buildRepeatExpansion.ts](../../../apps/frontend/src/components/scheduler/buildRepeatExpansion.ts#L85)
- [allocationDraft.ts](../../../apps/frontend/src/components/scheduler/allocationDraft.ts#L146)
- [allocationSlice.ts](../../../apps/frontend/src/store/slices/allocationSlice.ts#L91)
- [allocation_intent_service.ts](../../../apps/backend/app/services/planning/handlers/allocation_intent_service.ts#L58)
- [save_advisory.ts](../../../apps/backend/app/services/planning/save_advisory.ts#L18)
- [inverse.ts](../../../apps/backend/app/services/planning/inverse.ts#L33)
- [inverse.ts](../../../apps/backend/app/services/planning/inverse.ts#L138)
- [history.spec.ts](../../../apps/backend/tests/functional/planning/history.spec.ts#L486)
