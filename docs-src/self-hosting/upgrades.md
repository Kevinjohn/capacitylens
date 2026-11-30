---
title: Upgrades
description: Upgrade CapacityLens by fetching a new tag, building it and running the migration command, with a verified pre-migration backup.
---

# Upgrade CapacityLens

Keep the database and backup directory outside the clone. Before changing the running code, read
the release notes and confirm that a recent backup can be read. Use one process and stop it before
running the migration command.

## Upgrade to a new tag

These steps apply to repository-based installations. For an older archive installation, read
the source and destination release notes before reusing a database. Use the fresh-install
procedure below with a supported full beta export when the release requires it.

Stop the service first: the build replaces the directory the running server reads. Then fetch
the new tag, install the locked dependencies and build:

```bash
sudo systemctl stop capacitylens
cd /opt/capacitylens
sudo git fetch --tags
sudo git checkout vX.Y.Z
sudo pnpm install --frozen-lockfile
sudo env NODE_ENV=production HOST=127.0.0.1 PORT=0 LOG_LEVEL=error \
  APP_KEY=capacitylens-build-key-0123456789abcdef \
  APP_URL=https://127.0.0.1 CAPACITYLENS_PUBLIC_URL=https://127.0.0.1 pnpm run build
```

Run the upgrade from the new build directory as the service user and with the service's
environment file. Keep the service stopped until this command exits successfully.

```bash
cd /opt/capacitylens/apps/backend/build
sudo systemd-run --pipe --wait --collect --quiet --uid=capacitylens \
  -p WorkingDirectory=/opt/capacitylens/apps/backend/build \
  -p EnvironmentFile=/etc/capacitylens.env \
  -p Environment=NODE_ENV=production \
  /usr/bin/env node ace.js app:upgrade
```

If nginx serves the site from a copy of `packaging/release/capacitylens.nginx.conf`, compare that
copy with the new tag's file and copy over any changed `location` blocks before starting the
service. Upgrades never replace it. Its `location` blocks keep reset, confirmation and legacy
invitation paths out of the access log. Current invitations use `/invitation#token=…` and send
the bearer in API request bodies.

Ask the sender to resend any outstanding invitation whose link still contains the bearer in its
path. An operator can reissue an outstanding bootstrap invitation.

For a database that already has tables, `app:upgrade` delegates to SQLite Backup's
`db:upgrade --no-schema-generate`. The package writes and verifies an online pre-upgrade backup and
runs pending migrations through Lucid's migration runner. An empty database needs no pre-upgrade
backup. After a successful package run, CapacityLens checks that the migration journal records
every migration in the release. If any step fails, keep the service stopped, preserve the source
database and recovery files, and investigate the refusal.

An installation made before the install guide restricted `.git` may leave the clone's Git
metadata readable by the `capacitylens` service user. Keep it owned by root, which runs `git` in
these steps, and readable by root alone, then check that the service user cannot list it:

```bash
sudo chown -R root:root /opt/capacitylens/.git
sudo chmod 700 /opt/capacitylens/.git
sudo -u capacitylens ls /opt/capacitylens/.git
```

The last command must fail with `Permission denied`.

In the nginx site file, check that the TLS `server` block has `charset utf-8;`, exactly one
`add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;` and
`proxy_hide_header Strict-Transport-Security;`. Without the last directive, API responses carry the
header twice, once from nginx and once from the server. Copy any of the three that is missing from
the new tag's file.
If Caddy serves the site, copy the `header Strict-Transport-Security` line and the
`reverse_proxy` block with its `header_down` line from the new tag's
`packaging/release/Caddyfile.example`, then reload Caddy.

If you changed the nginx configuration, run `sudo nginx -t` and reload nginx after the test succeeds.
Once the upgrade and any proxy checks pass, start the service:

```bash
sudo systemctl start capacitylens
```

Check `/health/ready`. Keep the backup until the
new release has passed sign-in, reads, writes and backup checks. Pre-upgrade backups are kept
separately from daily/manual retention; copy them off-host and keep the needed recovery points.

## Restore beta planning into a fresh installation

A full beta-native JSON export can move planning without upgrading the source database. While
the source still runs, sign in as its Owner and download **Export JSON** from **Settings → Data and
support → Import and export**. Keep the file unchanged and preserve the source database.

Follow [Install without Docker](/self-hosting/install-without-docker) with a new database path,
bootstrap a new Owner and create the destination company. As that Owner, select **Import JSON**,
preview the full file and confirm **Replace data** with your destination password. The imported
name, supported settings and scheduling records replace the initial company data; its company ID
and sign-in records remain local. Scheduling IDs and relationships are preserved. Reinvite members
and establish their person links as needed.

Check all imported records and settings, make an allocation edit, and reload before retiring the
source installation. This imports only full `capacitylens-beta` version `2` documents. It does
not migrate authentication. Redacted and malformed documents are refused.

## Databases that cannot be upgraded

Startup and the operator commands refuse a database that has not recorded every migration this
release ships, with a `Database schema drift` message; run `app:upgrade` to apply them. They do
not compare the schema itself. A database created before the move to password-only sign-in, or
before a later change to the pre-release migrations such as the invitation `scope` column, the
Access Control memberships table or the move to one migration per table, cannot be upgraded in
place, whether or not it passes that check. Start a fresh database instead:

1. Stop the service and keep the old database file where it is.
2. Point `CAPACITYLENS_DB` at a new, unused path.
3. Follow [the native upgrade and start steps](/self-hosting/install-without-docker#_4-upgrade-the-database-and-start-the-service)
   to initialise the new database under the application's service user and environment.
4. [Print a setup link](/self-hosting/install-without-docker#_5-open) and send it to the Owner, who
   recreates the company and invites everyone again.

## Member-view state

The database backup includes current member-view control state and lifecycle events. A restored
mode still has its original deadline and must pass current credential and company-access checks.
Scheduling exports do not contain this control data.

## Roll back

Migrations are forward-only; there are no down migrations. To roll back an application release,
stop the service and restore the verified pre-upgrade backup to a separate database path, check out
and build the earlier tag, then point `CAPACITYLENS_DB` at that restored copy before starting it. Preserve the
upgraded database and all recovery files until the rollback is confirmed.

See [Backups and restore](/self-hosting/backups-and-restore) for backup handling and
[Monitoring](/self-hosting/monitoring) for readiness checks.
