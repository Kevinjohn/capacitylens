# US-PRI-02 — Preserve protected names on non-Owner writes

As a company Owner, I want permitted non-Owner edits to preserve private identity fields so that ordinary changes cannot expose or overwrite them.

**Status:** Current
**Access:** Owner manages privacy fields. Admin and Editor can submit permitted ordinary changes. Viewer and View as member are read-only.
**Entry:** Client and Project create or edit forms
**Documentation:** [Privacy](../../docs/security/privacy.md)
**Source:** [entity_write_service.ts](../../../apps/backend/app/services/planning/entity_write_service.ts); [entity_rules.ts](../../../apps/backend/app/services/planning/entity_rules.ts)

## Acceptance criteria

- A non-Owner's form omits the privacy controls and disables the projected **Name** for an existing private row. A valid ordinary update preserves the stored real name, privacy flag and code name, even if a submitted Name differed from the stored real name.
- A non-Owner update explicitly carrying `isPrivate` or `codeName` is refused, including false or null. On create only, omitted or empty privacy values are accepted. Empty means undefined, null or false.
- Invalid or unauthorised changes are refused without a mutation receipt. A permitted change returns the role-safe projection. The browser can reject an ordinary edit before submission if the quoted display name exceeds the limit. See [Edit an allowed field on a private row](../GAPS.md#differences-requiring-reconciliation).

## User flow

```mermaid
flowchart TD
  edit["Admin or Editor opens a private client or project"] --> fields["See its disabled display name and editable ordinary fields"]
  fields --> save["Save an ordinary change"]
  save -->|Valid and authorised| keep["See the saved fields and the same projected name"]
  save -->|Invalid or refused| error["Read the refusal"]
  save -->|Quoted name exceeds the limit| blocked["Browser validation blocks the edit"]
```

## Code flow

```mermaid
flowchart TD
  form["ClientForm or ProjectForm omits protected controls and disables Name for an existing private row"] --> check{"Is the draft valid in the browser?"}
  check -->|Invalid, including quoted Name over the limit| local["Show the field error without sending"]
  check -->|No changed ordinary value| SAME["Close without sending an update"]
  check -->|Valid| mutate["mutatePlanning checks live planning access"]
  mutate -->|Allowed| write["writeEntity checks restricted field presence before preparing the row"]
  mutate -->|Refused| denied["Refuse without persisting"]
  write -->|Forbidden privacy field| denied
  write -->|Allowed, including empty privacy values on create| begin["beginEntityWrite pins the stored protected values and builds the visible validation draft"]
  begin --> validate["Validate the row and run remaining domain checks in completeEntityWrite"]
  validate -->|Invalid| denied
  validate -->|Valid| persist["Persist allowed changes in the planning transaction"]
  persist --> reply["buildWrittenProjectionChanges supplies role-safe receipt changes"]
```

See [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) for mutation reconciliation and [Review archived records](../settings/US-SET-12-archived-deleted.md) for lifecycle actions.

**Code references:** [ClientForm.tsx](../../../apps/frontend/src/components/clients/ClientForm.tsx#L43) · [ProjectForm.tsx](../../../apps/frontend/src/components/projects/ProjectForm.tsx#L155) · [entity_write_service.ts](../../../apps/backend/app/services/planning/entity_write_service.ts#L80) · [Restricted fields](../../../apps/backend/app/services/planning/entity_rules.ts#L58) · [Begin write](../../../apps/backend/app/services/planning/entity_rules.ts#L290) · [Complete write](../../../apps/backend/app/services/planning/entity_rules.ts#L336) · [Receipt projection](../../../apps/backend/app/services/planning/mutation_changes.ts) · [operations.spec.ts](../../../apps/backend/tests/functional/planning/operations.spec.ts)
