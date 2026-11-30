---
title: When something goes wrong
description: Preserve data and credentials while diagnosing a CapacityLens service, database, backup or Owner-access incident.
---

# When something goes wrong

Preserve the database and logs before attempting recovery. Stop the service before changing release
files, restoring a database or running an offline operator command. Never use ad hoc SQL to change
account, membership, audit or migration records.

## The service is not ready

Check `/health/live` and `/health/ready` separately. If liveness fails, inspect the service manager
for startup errors and restart loops. If readiness fails, verify database path and permissions,
schema integrity, available disk space and backup-directory access. Do not expose
diagnostic details publicly.

## A backup failed or the disk is full

Keep the service available only if its database remains safe to write. Check free space and
permissions for `CAPACITYLENS_BACKUP_DIR`. Do not delete the only known-good backup to clear
space. Copy a verified backup off-host, resolve the capacity issue, then run
`node ace.js db:backup create` from `apps/backend/build`. Confirm it exits successfully, names a READY bundle,
and that the backup can be restored; `/health/ready` does not track backup success. For
restoration, follow
[Backups and restore](/self-hosting/backups-and-restore).

## An upgrade failed

Do not start the new release after `node ace.js app:upgrade` refuses or fails. Preserve the current
database, the pre-upgrade backup and the service logs. Do not edit the migration journal
or retry over a partial destination.
Use [Upgrades](/self-hosting/upgrades) for rollback and recovery.

## Sole Owner password recovery

Confirm the target is the sole active Owner, stop the service
and run the audited command from `apps/backend/build`:

```bash
node ace.js owner:reset-password owner@example.com --confirm-server-stopped
```

The result contains a single-use recovery link. Deliver it privately, do not paste it into logs or
support reports, and never set a password with direct database edits. The command refuses if the
target is not the sole active Owner or the database is not safe for recovery.

## A company has no Owner

The sole-Owner password reset requires an existing active Owner. If ownership is missing, stop
ownership changes, preserve the database and logs, and
[contact support](/self-hosting/ownership-transfer-recovery) with redacted diagnostics. If
recovery requires restoration, use a verified backup and check the membership state before
resuming normal operation.

## Emailed links do not arrive

Invitations, address confirmation and password resets need the `CAPACITYLENS_MAIL_*` settings.
Check them and the mail server's own logs. An Owner or Admin can resend an invitation from
**Team & access** once delivery works. Emailed links point at `CAPACITYLENS_PUBLIC_URL`, which must
be the browser-visible HTTPS address.

## Preserve incident evidence

Record the release version, incident time, affected operation and redacted readiness output. Keep
the database and backups access-controlled. Do not share passwords, session tokens, invitation
links, reset links, raw customer data or unredacted request logs in public issues.
