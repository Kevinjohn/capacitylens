# US-SET-10 — Open member management

As an Owner or Admin, I want to open the company member directory so that I can select the right member or invitation action.

**Status:** Current
**Access:** Owner and Admin with current member-management permission. Invitation controls require invitation-management permission.
**Entry:** Team & access → Members
**Documentation:** [Invite teammates](../../docs/admin/invite-teammates.md)
**Source:** [MembersSection.tsx](../../../apps/frontend/src/components/team/MembersSection.tsx); [useTeamDirectory.ts](../../../apps/frontend/src/components/team/useTeamDirectory.ts)

## Acceptance criteria

- The member directory for **Team & access** arrives from the shared scoped team read when the caller holds both member-management and invitation-management permission. An initial 403 keeps the directory section hidden. A later 403 clears cached directory access and shows **Retry**; transient failures preserve a previously accepted snapshot alongside an error notice and **Retry**, clearing the error once a retry or sibling refresh succeeds.
- **Invite someone** uses the roles and permissions available to the current manager. Its creation flow offers email delivery when configured and a copyable invitation link otherwise. **Invitations** reads its own list, and [Waiting for approval](../team/US-TEAM-16-review-admission-requests.md) reads its own paged admission request lists, which a reload of the directory reads again.
- **Invitations** shows **Loading invitations…** during the initial read and **No outstanding invitations.** when the unfiltered list is empty. The table is named **Outstanding invites**. It shows one server page of 25 invitations, ordered by role, then email address, then creation time and invitation ID, with the same page footer and announcements as the member lists. Its search (**Search outstanding invites**) matches email addresses on the server after typing pauses, ignoring case, and returns the list to its first page; a search with no match shows **No outstanding invites match** with **Clear search**. The list shows its previous page while loading a different page or search. On failure it shows **Retry** and can still display results already cached for the failed query. After an invitation is created, resent or revoked, the visible search and page refresh, and cached pages are marked stale.
- **Members** lists active members and **Suspended members** lists suspended ones; **Suspended members** appears when it has rows, a search or a read failure. **Active** and **Suspended** mark the selected list with an underline and a tinted background. Each list shows one server page of 25 members, ordered by role, then name, then user ID. A list's page footer (**Showing 1–25 of 64**, **Previous**, compact page numbers and **Next**) appears only when it holds more than 25 members; the current page carries `aria-current="page"`, and boundary controls are disabled but keep keyboard focus. A page change or search result is announced to screen readers without moving focus.
- Each list has its own initially empty, single-line search (**Search members**, **Search suspended members**, **Search outstanding invites**) with a 200-character limit. Member searches match name or email on the server after typing pauses and reset only the searched list to page 1. **Clear search** restores focus to the field. A search with no match shows **No members match** or **No suspended members match** with **Clear search**, distinct from the empty directory. On failure the affected list shows **Retry**; its search stays editable. As with invitations, an uncached page or search can fail with no rows.
- When a change empties the page shown, such as suspending its only member, the server returns that list's last page and the directory follows it. Ownership transfer candidates and Resource-link candidates come from the server for the whole company, whatever page or search is shown.

## User flow

```mermaid
flowchart TD
  team["Open Team & access"] --> directory{"Member directory available?"}
  directory -->|Awaiting access or initial 403| hidden["Member actions stay hidden"]
  directory -->|Other read failure or later 403| retry["Read the error and select Retry"]
  retry --> directory
  directory -->|Available| lists["Review Members, Suspended members or Invitations"]
  lists -->|Search or clear search| first["Return this list to its first page"]
  first --> lists
  lists -->|More than 25 results| paging["Choose the previous, next or numbered page"]
  paging --> lists
  lists -->|Search has no matches| empty["Clear search to see the list again"]
  empty --> first
  lists -->|Page or search failed| listError["Read the list error and select Retry"]
  listError --> lists
  lists -->|Choose a row| action["Open an available member or invitation action"]
```
