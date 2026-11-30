---
title: Install and operations FAQ
description: Answers about native installation, authentication, backups, upgrades, monitoring and recovery.
next: false
---

# Install and operations FAQ

## Installation

### Do I need Docker?

No. [Choose instructions for your release](/self-hosting/install#choose-instructions-for-your-release).
The published `v0.75.0-alpha.1` uses an archive. Releases that publish both images can also use
[Docker Compose](/self-hosting/install-with-docker).

### Which Node version should I use?

Use Node 24.19.0 or later within the 24.x line. The service needs this runtime on the host.

### Is the local demo an installation route?

No. The demo uses disposable SQLite storage and resets when its command restarts. Do not use it for company
records.

### Who creates the first company?

The person who accepts the [one-time setup invitation](/self-hosting/install-without-docker#_5-open)
chooses a password, then
enters **Company name** in the browser and selects **Create company**. The company opens with that
identity as Owner. No company command or service restart is needed. See
[first-company setup](/owner/create-your-company).

The server blocks additional open sign-up until the first company exists, even when enabled in
configuration. If multiple identities already exist before the company,
browser setup refuses; resolving that exceptional state currently needs the hosting operator's
stopped-server `company:initialize` initialiser. It is not part of the normal installation.

### Which sign-in methods are available?

Email and password only. There is no Google, Microsoft or other company sign-in. Invitations and
password resets are emailed, so configure mail delivery.

## Operations

### What should I monitor?

Check `/health/live` for process liveness and `/health/ready` for database readiness. Check backup
logs and recent completed backups separately.
Also watch disk space, service restarts and the freshness of off-host backups. See
[Monitoring](/self-hosting/monitoring).

### Is a scheduled backup enough?

Only when backups are copied off-host, protected and proven restorable. Keep the original database
until a restore has passed startup checks. See [Backups and restore](/self-hosting/backups-and-restore).

### Can I upgrade by replacing the files and restarting?

No. Stop the service and follow [Upgrades](/self-hosting/upgrades#upgrade-to-a-new-tag). Run the
upgrade in the new build directory as the service user with the service environment. The command
backs up the existing database before migrating. Start the service only after the command succeeds.

### How do I recover the sole Owner's access?

Follow [Recover a sole Owner's local password](/self-hosting/backups-and-restore#recover-a-sole-owner-s-local-password)
for the stopped-server command and its required service environment. The audited command issues a
single-use link for the eligible sole Owner. Deliver the link privately. The generic Account Kit
reset-link command is not registered.

### How do I move to a new host?

Install the application on the new host without starting the service. Transfer a verified bundle
securely and follow [Restore a bundle](/self-hosting/backups-and-restore#restore-a-bundle) to stage
it into a new database path under the service user, then update `CAPACITYLENS_DB` and upgrade the
staged copy. Verify readiness and sign-in before changing DNS. Keep the original database and
secrets until the move is accepted.

### How do I uninstall?

Stop and disable the service, preserve any recovery files you need, then remove the service unit,
release directories, environment file, data directory and proxy configuration. Deleting the data
directory permanently removes the database, audit data and local backups; verify an off-host
backup first.
