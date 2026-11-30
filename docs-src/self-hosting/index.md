---
title: Install and run CapacityLens
description: Choose instructions for your CapacityLens release, then configure HTTPS and backups and hand the service to its Owner.
prev: false
next: false
---

# Install and run CapacityLens

CapacityLens runs as one Node process and stores company data in SQLite. These steps are for
whoever manages your hosting. That person also handles backups, upgrades and service health.
Start at [Install CapacityLens](/self-hosting/install#choose-instructions-for-your-release) to
choose instructions for your release. The published `v0.75.0-alpha.1` uses a release archive.
The steps below describe the current source and apply to releases that support installation from
a repository clone.

1. **Clone** the repository at a release tag, then run `pnpm install --frozen-lockfile` and
   `pnpm run build`.
2. **Run** it under a process manager behind an HTTPS proxy, with your configuration and the
   database upgrade, then print the setup link.
3. **Open** the link and complete sign-in and company naming in the browser.

[Install without Docker](/self-hosting/install-without-docker) gives the exact Linux commands;
[Deploy on a managed host](/self-hosting/managed-vps/) explains the process-manager requirements.
[Docker support](/self-hosting/install-with-docker) is available for releases that publish both
images. That Compose stack includes an optional HTTPS proxy. For a native installation, run the
proxy on the same host and connect it to the application's loopback listener.

Before handover, read [Configuration](/self-hosting/configuration),
[TLS and networking](/self-hosting/tls-and-networking), [Backups and restore](/self-hosting/backups-and-restore),
[Upgrades](/self-hosting/upgrades) and [Monitoring](/self-hosting/monitoring).

## Support

The operator owns backups, upgrades, service health, disk capacity and changes to sign-in settings.
For an incident, see [When something goes wrong](/self-hosting/incidents). For community help, see
[Get help](/open-source#get-help); do not include credentials, bearer links or private customer
data in a public report.

## Other ways to try CapacityLens

[Try the demo](/getting-started/try-the-demo) for temporary demo data. The demo is not an
installation route and must not hold production scheduling data.
