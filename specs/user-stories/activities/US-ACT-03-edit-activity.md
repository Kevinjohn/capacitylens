# US-ACT-03 — Edit an activity

As an Editor, I want to edit an activity name, kind or project so that its catalogue and schedule details stay current.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Activities screen → activity row → Edit
**Documentation:** [Guide](../../docs/using/activities.md)
**Source:** [ActivityList.tsx](../../../apps/frontend/src/components/activities/ActivityList.tsx) · [ActivityForm.tsx](../../../apps/frontend/src/components/activities/ActivityForm.tsx)

## Acceptance criteria

- After a successful kind change from a selected group, Activities shows the new group. **All** stays selected when editing from **All**.

| Field   | Control          | Required/default/conditions                                                                                                                                                                                                                                                |
| ------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name    | Text field       | Required; current value prefilled; at least 2 letters or digits; up to 100 characters after normalization                                                                                                                                                                  |
| Kind    | Segmented choice | Current kind prefilled; options in order: Internal, All projects, Project-specific                                                                                                                                                                                         |
| Project | Picker           | Shown and required for Project-specific. Prefills the current project. Lists active projects as **Client / Project** when the client resolves. The supplied archived or missing current reference appears as a disabled fallback. Changing to another kind clears Project. |

- **Save** and the editors are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- Switching away from All projects clears explicit project attribution on linked allocations. A change that would violate a linked placeholder’s project binding is refused.
- If the kind changes and the company has restorable items, **Save** asks for counted consent before committing. **Cancel** in that prompt declines the confirmed resend and keeps the draft open.

## User flow

```mermaid
flowchart TD
  Open["Open Edit activity"] --> Form["Change the permitted fields"]
  Form -->|Footer Cancel| Close["Dismiss the form; a dispatched save may finish"]
  Form -->|Escape or outside| Dirty{"Form dirty?"}
  Dirty -->|yes| Warn["See unsaved-changes warning and keep the form open"]
  Dirty -->|no| Close
  Form -->|Save| Save["Check inputs and opening values"]
  Save -->|invalid| Field["Read the field error and keep the draft"]
  Save -->|stale| Reopen["Reopen the form to edit current values"]
  Save -->|unchanged| Same["Close with saved values unchanged"]
  Save -->|accepted| Done["See the projected update"]
  Save -->|counted confirmation| Consent["This change clears the shown number of restorable items"]
  Consent -->|Cancel| Stay["Return to the open draft without saving"]
  Consent -->|Save change| Recheck{"Can the confirmed change still be saved?"}
  Recheck -->|no| Recover["See the refusal; reopen a stale edit"]
  Recheck -->|accepted| Done
  Save -->|refused| Error["See the error and keep the draft"]
  Save -->|unconfirmed| Unknown["Check whether the change saved before trying again"]
  Recheck -->|unconfirmed response| Unknown
```

## Code flow

```mermaid
flowchart TD
  Open["ActivityList opens ActivityForm from Edit"] --> Action{"Form action"}
  Action -->|Footer Cancel| Close["Dismiss form; useFormLifetimeClose guards late effects"]
  Action -->|Escape or outside| Dirty{"Form dirty?"}
  Dirty -->|yes| Warn["Show unsaved-changes warning and keep form open"]
  Dirty -->|no| Close
  Action -->|Save| Prepare["useEditSubmit runs prepareSave and checks opening updatedAt"]
  Prepare -->|invalid| Field["Mark field; retain draft"]
  Prepare -->|stale| Stale["Ask member to reopen the form"]
  Prepare -->|current| Diff["updateActivity → buildCatalogueUpdate"]
  Diff -->|unchanged| Close
  Diff -->|changes| Send["Send catalogue.update with opening updatedAt"]
  Send --> Commit["CatalogueIntentService.save validates scoped fields and writes in planning transaction"]
  Commit -->|invalid placeholder relation or refusal| Reply["useEditSubmit keeps the draft with error"]
  Commit -->|resulting kind disallows attribution| Attribution["Clear project attribution from linked allocations"]
  Commit -->|resulting kind allows attribution| Check{"Activity kind changed?"}
  Attribution --> Check
  Check -->|yes| Consent["PlanningService checks restoration consent before committing"]
  Check -->|no| Result["Reconcile the write through the planning cache"]
  Consent -->|no confirmation needed, or confirmed resend commits| Result
  Consent -->|declined or refused| Keep["Keep the draft open"]
  Result -->|accepted receipt| Done["Close and show projected update"]
  Result -->|unconfirmed| Unknown["Refresh canonical state; keep draft open with the error"]
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers access, refusal, receipt reconciliation and refresh. An already dispatched write can still settle if the form unmounts. The active list excludes hidden ancestry. Changing Project or leaving Project-specific clears the local phase immediately, even if you return to the original Project and Kind. A name-only edit preserves it. [Restoration consent](../REFERENCE.md#restoration-consent) covers the counted prompt, rollback, recheck and clearing history on an actual kind change.

**Code references:**

- [ActivityList](../../../apps/frontend/src/components/activities/ActivityList.tsx#L281)
- [ActivityForm](../../../apps/frontend/src/components/activities/ActivityForm.tsx#L131)
- [useEditSubmit](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44)
- [FormButtons](../../../apps/frontend/src/components/common/FormButtons.tsx#L17)
- [typed planning actions](../../../apps/frontend/src/store/typedPlanningActions.ts#L188)
- [catalogue intent builder](../../../apps/frontend/src/data/planning/planningIntents.ts#L460)
- [CatalogueIntentService.save](../../../apps/backend/app/services/planning/handlers/catalogue_intent_service.ts#L36)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
- [Project options](../../../apps/frontend/src/components/common/projectOptions.ts#L25)
- [Retained references and placeholder validation](../../../apps/backend/app/services/planning/entity_validation/domain.ts#L178)
