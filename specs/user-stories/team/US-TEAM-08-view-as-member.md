# US-TEAM-08 — View the company as a member

As an Owner or Admin, I want to view the app as another active member ranked at or below me so that I can understand what that member sees.

**Status:** Current
**Access:** Owner, Admin; another active member ranked at or below you is the target
**Entry:** Team & access → Members → View the app as this member
**Documentation:** [Roles and permissions](../../docs/getting-started/roles-and-permissions.md)
**Source:** [MemberRow.tsx](../../../apps/frontend/src/components/team/MemberRow.tsx); [MasqueradeBanner.tsx](../../../apps/frontend/src/components/MasqueradeBanner.tsx)

## Acceptance criteria

- On the row of another active member ranked at or below you, the eye button (**View the app as {member}**) opens **View as this member?**; **View as member** starts the view as that member and **Cancel** closes the dialog.
- The row's action availability comes from the server-projected `mayMasquerade` value; hiding the action is not the write or read authorization check.
- A banner reads **Viewing as {name}** with **Ends {time}** and offers **End now**.
- The view as a member is read-only and expires after 15 minutes. Starting, ending, expiry, or observing a cross-tab or server-ended boundary change performs a full page reload to `/` so permissions, caches, and planning state always bootstrap cleanly from the server. Signing out ends the sign-in for this browser.
- Other signed-in sessions observe the same view as that member, or its end, on their next request and reload cleanly when the effective identity changes.
- A change sent from a page loaded before View as member started or ended is refused, and the page reloads cleanly back into the authoritative server state.

## User flow

```mermaid
flowchart TD
    Row["Open an active member's row"] --> Confirm["Select View the app as {member}, then View as member"]
    Confirm -->|Refused or another write is in progress| Error["Read the start error and try again when ready"]
    Confirm -->|Started| View["App reloads cleanly to / in read-only member view with banner and expiry"]
    View --> End["Select End now"]
    End -->|Confirmed or server already ended it| Own["App reloads cleanly to / in your own company view"]
    End -->|Still active after an error| View
    View --> Expired["On expiry or server-ended context, reload cleanly to /"]
```
