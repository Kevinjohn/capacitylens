# US-CLI-05 — Mark a client private with a code name

As an Owner, I want to set a client code name so that non-Owners see the safe name while Owners retain the real name.

**Status:** Current
**Access:** Editor and above for ordinary fields; Owner only for privacy and code-name fields
**Entry:** Clients screen → Add client, or client row → Edit (Owner)
**Documentation:** [Clients and projects guide](../../docs/using/projects.md)
**Source:** [ClientList.tsx](../../../apps/frontend/src/components/clients/ClientList.tsx) · [ClientForm.tsx](../../../apps/frontend/src/components/clients/ClientForm.tsx)

## Acceptance criteria

| Field         | Control    | Required/default/conditions                                                                                                                                                                                      |
| ------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name          | Text field | Required, at least 2 letters or digits, up to 100 characters after normalization. Blank on Add and prefilled with the real name for the Owner on Edit. Non-Owners see a disabled quoted Name on private records. |
| Use code name | Switch     | Owner only. Off on Add and prefilled on Edit.                                                                                                                                                                    |
| Code name     | Text field | Owner only. Shown and required when the switch is on. At least 2 letters or digits, up to 100 characters after normalization, initially blank on Add and prefilled with the current code name on Edit.           |

- The other form fields follow [add client](US-CLI-01-add-client.md) or [edit client](US-CLI-02-edit-client.md).
- Turning the switch off and saving an existing private client clears the code name. After an accepted save, the Owner sees the real name. Other roles see the quoted code name for a private client and its real name when public.
- A change to an existing record’s privacy or code name can ask for restoration consent. A private create skips that prompt.
- The fields and **Save** are disabled while a save is pending. Footer **Cancel** dismisses the form even while a request is pending. A dispatched request can still settle. Escape or clicking outside closes a clean form. For a dirty form, it shows a warning and keeps the form open.
- A 99- or 100-character code name can block the ordinary non-Owner form edit described in [edit client](US-CLI-02-edit-client.md).

## User flow

```mermaid
flowchart TD
  Entry["Owner opens Add or Edit client"] --> Form["Turn on Use code name and enter Code name, or turn it off to clear it"]
  Form -->|Footer Cancel| Closed["Dismiss the form; a dispatched save may finish"]
  Form -->|Save| Save["Check the fields"]
  Save -->|invalid or stale| Field["Correct the field or reopen a stale edit"]
  Save -->|accepted| Done["See the current real or projected name under each role"]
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
  Entry["ClientList opens ClientForm through Add or Edit"] --> Owner{"usePrivateNameFields allows privacy edits?"}
  Owner -->|no| Protected["Omit controls and disable protected Name"]
  Owner -->|yes| Form["PrivateNameFields supplies Use code name and Code name"]
  Form -->|Footer Cancel| Close["Dismiss form; useFormLifetimeClose guards late effects"]
  Form -->|Save| Check["useEditSubmit parses name, privacy patch and opening row"]
  Check -->|invalid or stale| Error["Keep draft and report error"]
  Check -->|create| Create["addClient sends catalogue.create"]
  Check -->|edit, unchanged| Close
  Check -->|edit, changed| Update["updateClient sends catalogue.update with opening updatedAt"]
  Create --> Restricted["CatalogueIntentService.save checks server restricted-field authority"]
  Update --> Restricted
  Restricted -->|refused| Error
  Restricted -->|actual change to existing privacy fields| Consent["PlanningService checks restoration consent before committing"]
  Restricted -->|valid create or ordinary update| Receipt["Commit role-projected receipt"]
  Consent -->|counted confirmation required| Prompt["Roll back. Cache opens the restoration confirmation"]
  Prompt -->|Cancel| Keep["Keep the draft open"]
  Prompt -->|Save change| Resend["Cache resends the same intent and opening tokens with the confirmed count"]
  Resend -->|Checks pass| Receipt
  Resend -->|Refused or unconfirmed| Error
  Consent -->|No items or matching confirmed count| Receipt
  Receipt -->|unconfirmed| Error
  Receipt -->|acknowledged| Saved["useEditSubmit closes form after accepted receipt"]
```

[Restoration consent](../REFERENCE.md#restoration-consent) covers clearing recovery and prior history, and [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes) covers transport, projection and refresh outcomes. Protected-field validation is owned by the server even when the browser hides the controls.

**Code references:**

- [ClientForm](../../../apps/frontend/src/components/clients/ClientForm.tsx#L95)
- [usePrivateNameFields](../../../apps/frontend/src/components/common/usePrivateNameFields.ts#L18)
- [useEditSubmit](../../../apps/frontend/src/hooks/useEditSubmit.ts#L44)
- [typed planning actions](../../../apps/frontend/src/store/typedPlanningActions.ts#L179)
- [CatalogueIntentService.save](../../../apps/backend/app/services/planning/handlers/catalogue_intent_service.ts#L36)
- [Restricted fields](../../../apps/backend/app/services/planning/restricted_fields.ts#L21)
- [Role projection](../../../apps/backend/app/services/planning/state_projection.ts#L10)
- [Restoration consent tests](../../../apps/backend/tests/functional/planning/restoration_pending_batches.spec.ts#L30)
- [Restoration consent](../REFERENCE.md#restoration-consent)
- [Planning reads and writes](../REFERENCE.md#planning-reads-and-writes)
