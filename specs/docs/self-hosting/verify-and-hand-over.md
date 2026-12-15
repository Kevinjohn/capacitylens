---
title: Verify and hand over
description: Check native service readiness, persistence and backup recovery, and agree who maintains hosting.
---

# Verify and hand over

Before people use the installation, confirm that the service is stable, HTTPS reaches the
application, and its data survives a restart.

## Check the running service

From the host, check liveness and readiness through the public HTTPS address:

```bash
curl -fsS https://capacity.example.com/health/live
curl -fsS https://capacity.example.com/health/ready
```

Liveness proves that the process answers. Readiness checks database connectivity and the
migration-journal result recorded at boot. An empty database can pass. Investigate a failing
response before handover and verify backups separately.

## Set up the first Owner

If you are the Owner, use the setup link yourself. If you manage hosting for someone else, give
the Owner the public address, [browser setup instructions](/owner/create-your-company) and your
contact details. Send them the unused setup link privately and let them accept it and create the
company.

## Confirm persistence and backups

Ask the signed-in Owner to read the schedule and make a harmless test change. Restart the service
and ask them to sign in again if needed and confirm the change remains. Check that a completed
backup exists under `CAPACITYLENS_BACKUP_DIR` and copy a protected backup off-host. Follow
[Backups and restore](/self-hosting/backups-and-restore) to validate recovery on an isolated path.

<span id="hand-over-access"></span>

## Agree who maintains hosting

Confirm that an invitation email arrives before the team relies on mail. Agree who manages
upgrades, backups, readiness monitoring and mail delivery. Keep credentials and links out of
deployment logs and public support channels.
