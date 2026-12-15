---
title: Diagnostics
description: Copy a privacy-safe support report about the app build, server status and this browser to include with a problem report.
prev: false
next: false
---

# Diagnostics

Copy a support report from here and paste it into your problem report.

Only Owners and Admins see the **Diagnostics** link on **Help** or can find it in the
command palette. Editors and Viewers who visit `/diagnostics` return to the schedule. The disposable demo uses the same role checks.

## Copy a support report

![Diagnostics with observed server checks and the fixed Support report above Copy diagnostics](../screenshots/flows/diagnostics.jpg)

1. Open **Diagnostics** and wait for the server check to finish. Copy is disabled while it is checking.
2. Select **Copy diagnostics**. A message confirms the copy, or says the browser blocked the
   clipboard.
3. Paste the report into your request.

The page shows exactly the text that is copied:

- the app version, build revision, deployment mode and export schema;
- server connectivity, database status, the latest schema migration and the creation time
  recorded in the newest backup bundle, as observed when the page opened (**Observed at**);
- the browser's viewport, time zone and language. The user-agent field is always **Unknown**.

A failed server check shows **unavailable** once the observation settles. Other values the page cannot read show **Unknown** or **unavailable**. The newest backup time is
**Unknown** when it cannot be read or no backup is found. This recorded time does not establish that
a backup completed successfully, is intact or can be restored. If the build provides a revision or feedback address,
**Build details** shows it and may include a **Send feedback** link.

Diagnostics does not verify backup health. Operators check service logs and completed backups as
described in [Backups and restore](/self-hosting/backups-and-restore).

The report is a snapshot: reopen the page to check the server again.

## What the report leaves out

No names, email addresses, identifiers, company data, passwords, invitation or session values,
hostnames, file paths or raw error messages.
