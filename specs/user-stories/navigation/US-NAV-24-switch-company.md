# US-NAV-24 — Switch company

As a person who belongs to more than one company, I want to switch between them so that I can work in each without signing out.

**Status:** Current

**Access:** Owner, Admin, Editor, Viewer, with an active membership in more than one company.

**Entry:** Sidebar header → company name (accessible name **Switch company**).

**Documentation:** [See your work](../../docs/using/index.md#if-you-belong-to-more-than-one-company)

**Source:** [CompanySwitcher.tsx](../../../apps/frontend/src/components/CompanySwitcher.tsx); [companyEntry.ts](../../../apps/frontend/src/components/app-shell/companyEntry.ts)

**Coverage:** [multi-company.auth.spec.ts](../../../e2e/multi-company.auth.spec.ts); [CompanySwitcher.test.tsx](../../../apps/frontend/src/components/CompanySwitcher.test.tsx)

## Acceptance criteria

- The picker shows the open company and lists every company the person can enter. It is hidden with one company, during View as member and while the desktop sidebar is collapsed to icons.
- Choosing another company opens it, and this browser remembers the choice for the next visit.
- While a schedule change is still saving, the current company stays open and **Wait for pending schedule changes to finish before switching company.** is shown.
- Switching clears the session’s Undo and Redo history.

## User flow

```mermaid
flowchart TD
  open["Select the company name in the sidebar header"] --> choose["Choose another company"]
  choose -->|A schedule change is still saving| wait["Read the notice and stay in the current company"]
  choose -->|Nothing is saving| switched["The chosen company opens and is remembered in this browser"]
```
