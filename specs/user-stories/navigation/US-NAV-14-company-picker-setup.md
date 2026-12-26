# US-NAV-14 — Set up and open the installation company

As an initial admitted person, I want to initialise the empty installation’s company so that the company can begin planning.

**Status:** Current

**Access:** Initial admitted identity only during empty-install setup; subsequent entry requires membership

**Documentation:** [Create Your Company](../../docs/owner/create-your-company.md)

**Entry:** Set up your company on an empty installation

**Source:** [CompanySetup.tsx](../../../apps/frontend/src/auth/CompanySetup.tsx)

## Acceptance criteria

The reminder below **Time zone** explains that neither calendar choice can be edited in Settings later. Both calendar controls reference it. **Language** can be changed later in Settings.

| Field          | Control    | Required/default/conditions                                                                                                  |
| -------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Company name   | Text input | Required, initially blank. Normalized on submit, up to 100 Unicode characters                                                |
| Language       | Select     | Shipped languages only. Defaults to `CAPACITYLENS_DEFAULT_LANGUAGE` (`en`). Changing it re-renders the setup screen at once. |
| Week starts on | Select     | Monday or Sunday, defaults to Monday                                                                                         |
| Time zone      | Select     | Supported time zones only. Defaults to GMT (`Etc/GMT`)                                                                       |

- **Create company** is disabled for a blank name and all fields and both actions are disabled while **Creating company…** is shown.
- Successful creation creates the company and its first Owner, storing the chosen language, week start and time zone. The session and company directory then determine the next screen. A successful creation can still require an inline page-refresh instruction when the session check returns no result or setup still appears required. A session error opens the outer **Try again** screen. For a concurrent setup conflict, another tab’s result is accepted only after verifying the caller owns the sole company and rechecking access. The calendar choices are fixed after ordinary setup, while company language can be updated in Settings.

## User flow

```mermaid
flowchart TD
  INVITE["Accept the operator’s bootstrap invitation and sign in"] --> FORM["Set up your company"]
  FORM -->|Sign out| OUT["Leave setup"]
  FORM --> SUBMIT["Enter company name and calendar choices, then select Create company"]
  SUBMIT -->|Invalid or refused| ERR["Read the setup error"]
  SUBMIT -->|Created or another tab created your sole Owner company| CHECK{"Session recheck after setup"}
  CHECK -->|Access allowed| COMPANY["Company entry loads; Schedule waits for the company date"]
  CHECK -->|Signed out or limited access| GATE["Follow the screen shown"]
  CHECK -->|Missing result or setup still required| RETRY["Follow the inline refresh message"]
  CHECK -->|Session error| AUTHERROR["Session error screen offers Try again"]
```
