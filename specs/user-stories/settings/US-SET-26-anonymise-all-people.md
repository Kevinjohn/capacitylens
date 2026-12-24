# US-SET-26 — Anonymise all people

As an Owner, I want to anonymise all people so that identifying details and dependent notes are removed company-wide.

**Status:** Current
**Access:** Owner with current company access, outside View as member.
**Entry:** Settings → Data and support → Anonymise all people
**Documentation:** [Settings](../../docs/using/settings.md#data-and-support)
**Source:** [CompanyAnonymiseSection.tsx](../../../apps/frontend/src/components/settings/CompanyAnonymiseSection.tsx); [PasswordConfirmationDialog.tsx](../../../apps/frontend/src/auth/PasswordConfirmationDialog.tsx)

## Acceptance criteria

| Field    | Control        | Required/default/conditions                       |
| -------- | -------------- | ------------------------------------------------- |
| Password | Password input | Initially blank. Required current Owner password. |

- **Anonymise all people** opens the warning, whose footer holds **Cancel** and **Anonymise all people**. Cancel the warning to close it, or select **Anonymise all people** again to open the password dialog in its place. Cancel the password dialog to return to the warning, or select **Continue** to confirm.
- While the request runs, a dialog that cannot be dismissed says **Anonymising people…**.
- The scrub covers every resource kind, including inactive rows, and their allocation and time-off notes. Resources, company, catalogue, memberships and links remain. Archive statuses are retained.
- Success shows **People anonymised** with **All people in this company have been anonymised. Reload to view the updated schedule.** and **Reload**. Selecting **Reload** or dismissing the dialog reloads the whole page.
- If the outcome is uncertain, planning writes stay suspended and the warning offers **Reload**. **Cancel** closes the warning. Reopening **Anonymise all people** offers **Reload** again, and leaving the page reloads it. The error notification can be dismissed. If the person left the page or changed companies while the request was pending, a confirmed or uncertain outcome reloads the page at once.

## User flow

```mermaid
flowchart TD
  open["Select Anonymise all people"] --> warning["Review irreversible warning"]
  warning -->|Cancel| close["Close warning"]
  warning -->|Anonymise all people| proof["Enter Password and select Continue"]
  proof -->|Cancel| warning
  proof -->|Password refused| proof
  proof -->|Checked| pending["Wait while Anonymising people… shows"]
  pending -->|Confirmed| done["Read People anonymised and select Reload"]
  done -->|Reload or dismiss| reload["Page reloads with company data"]
  pending -->|Confirmed or uncertain after leaving the page or changing company| reload
  pending -->|Refused or blocked before send| error["Read the error"]
  pending -->|Uncertain in current company| recover["Read the error and select Reload"]
  recover --> reload
  recover -->|Cancel| closed["Close the warning"]
  closed -->|Open the warning again| recover
  closed -->|Leave the page| reload
```
