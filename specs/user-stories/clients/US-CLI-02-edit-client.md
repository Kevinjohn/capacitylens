# US-CLI-02 — Edit a client

As an Editor, I want to edit a client name and colour so that the updated details appear wherever the client is shown.

**Status:** Current
**Access:** Editor and above (Editor, Admin, Owner)
**Entry:** Clients screen → client row → Edit
**Documentation:** [Clients and projects guide](../../docs/using/projects.md)
**Source:** [ClientList.tsx](../../../apps/frontend/src/components/clients/ClientList.tsx) · [ClientForm.tsx](../../../apps/frontend/src/components/clients/ClientForm.tsx)

## Acceptance criteria

| Field         | Control         | Required/default/conditions                                                                                                                                                        |
| ------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name          | Text field      | Required; current value prefilled; disabled for non-Owners when the client uses a code name; at least 2 letters or digits; up to 100 characters after normalization                |
| Use code name | Switch          | Owner only; current value prefilled                                                                                                                                                |
| Code name     | Text field      | Owner only; shown and required when Use code name is on; prefilled with the current code name when present; at least 2 letters or digits; up to 100 characters after normalization |
| Colour        | Preset swatches | Current colour preselected                                                                                                                                                         |

- The fields and **Save** are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- Members with ordinary edit access see a disabled quoted Name on a private client. A 99- or 100-character code name makes the quoted Name exceed the form limit and blocks ordinary edits before dispatch. See [Decision gaps](../GAPS.md).
- If privacy or code name changes and the company has restorable items, **Save** asks for counted consent before committing. **Cancel** in that prompt declines the confirmed resend and keeps the draft open.

## User flow

```mermaid
flowchart TD
  Open["Open Edit client"] --> Form["Change the permitted fields"]
  Form -->|Footer Cancel| Close["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Save["Check inputs and opening values"]
  Save -->|invalid| Field["Read the field error and keep the draft"]
  Save -->|quoted private name exceeds limit| Protected["See error on the disabled Name field"]
  Save -->|stale| Reopen["Reopen the form to edit current values"]
  Save -->|unchanged| Same["Close with saved values unchanged"]
  Save -->|accepted| Done["See the projected update"]
  Save -->|counted confirmation| Consent["This change clears the shown number of restorable items"]
  Consent -->|Cancel| Stay["Return to the open draft without saving"]
  Consent -->|Save change| Recheck{"Can the confirmed change still be saved?"}
  Recheck -->|no| Recover["See the refusal; reopen a stale edit"]
  Recheck -->|accepted| Done
  Recheck -->|unconfirmed response| Unknown
  Save -->|refused| Error["See the error and keep the draft"]
  Save -->|unconfirmed| Unknown["Check whether the change saved before trying again"]
```

## Code flow

```mermaid
flowchart TD
  Open["ClientList opens ClientForm from Edit"] --> Action{"Form action"}
  Action -->|Footer Cancel| Close["Dismiss form; useFormLifetimeClose guards late effects"]
  Action -->|Save| Prepare["useEditSubmit runs prepareSave and checks opening updatedAt"]
  Prepare -->|invalid, including an overlong projected Name| Field["Mark field; retain draft"]
  Prepare -->|stale| Stale["Ask member to reopen the form"]
  Prepare -->|current| Diff["updateClient → buildCatalogueUpdate"]
  Diff -->|unchanged| Close
  Diff -->|changes| Send["Send catalogue.update with opening updatedAt"]
  Send --> Commit["CatalogueIntentService.save validates scoped fields and writes in planning transaction"]
  Commit -->|refused or unconfirmed| Reply["useEditSubmit keeps the draft with error"]
  Commit -->|actual change to existing privacy or code name| Consent["PlanningService checks restoration consent before committing"]
  Commit -->|ordinary accepted update| Done["Close after accepted receipt; show projected update"]
  Consent -->|No items or matching confirmed count| Done
  Consent -->|Confirmation required| Prompt["Roll back. Cache opens the restoration confirmation"]
  Prompt -->|Cancel| Keep["Keep the draft open"]
  Prompt -->|Save change| SendConfirmed["Cache resends with the confirmed count and opening tokens"]
  SendConfirmed -->|Acknowledge| Done
  SendConfirmed -->|Refused or unconfirmed| Reply
```

[Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers access, refusal, receipt reconciliation and refresh. An already dispatched write can still settle if the form unmounts. Server restrictions preserve protected stored values during an ordinary allowed edit. The disabled quoted Name can fail `parseName` before that server check. [Restoration consent](../REFERENCE.md#restoration-consent) covers actual updates to the privacy fields.

**Code references:**

- [ClientList](../../../apps/frontend/src/components/clients/ClientList.tsx#L127)
- [ClientForm](../../../apps/frontend/src/components/clients/ClientForm.tsx#L77)
- [useEditSubmit](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44)
- [FormButtons](../../../apps/frontend/src/components/common/FormButtons.tsx#L17)
- [typed planning actions](../../../apps/frontend/src/store/typedPlanningActions.ts#L180)
- [catalogue intent builder](../../../apps/frontend/src/data/planning/planningIntents.ts#L460)
- [CatalogueIntentService.save](../../../apps/backend/app/services/planning/handlers/catalogue_intent_service.ts#L36)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
- [Restricted fields](../../../apps/backend/app/services/planning/restricted_fields.ts#L21)
- [Private name fields](../../../apps/frontend/src/components/common/usePrivateNameFields.ts#L18)
