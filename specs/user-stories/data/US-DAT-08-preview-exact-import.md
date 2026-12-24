# US-DAT-08 — Confirm the exact import operation

As an Owner, I want to confirm the exact import operation so that my password cannot authorise a different replacement.

**Status:** Current
**Access:** Owner with live import authority, outside View as member.
**Entry:** Import preview → Replace data → password confirmation
**Documentation:** [Settings](../../docs/using/settings.md#import-and-export)
**Source:** [ImportExport.tsx](../../../apps/frontend/src/components/ImportExport.tsx)

## Acceptance criteria

- Enter the current **Password** and use **Continue** in [Preview and replace company data](US-DAT-02-import-json.md). The confirmation request carries no import document; it binds the previewed company revision and the canonical parsed document's lowercase SHA-256 digest (64 hexadecimal characters). It expires after five minutes and is for this one action. It works only in the sign-in session that made it. Five wrong passwords within a minute block confirmation for 20 minutes.

- **Cancel** returns to the replacement warning. A password refusal leaves its form open. If planning has unsettled changes, the browser stops before sending the apply. A stale apply is refused, rolls back the proof spend and requires a new preview.

## User flow

```mermaid
flowchart TD
  preview["Review import preview → Replace data"] --> password["Enter current Password → Continue"]
  password -->|Accepted and planning ready| apply["Proceed with the reviewed import"]
  password -->|Refused| error["Read error in password form"]
  password -->|Planning unsettled| blocked["Read notice and settle planning first"]
  password -->|Cancel| preview
```
