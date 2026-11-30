---
title: Install CapacityLens
description: Clone CapacityLens at a release tag, build it and run it on a Linux host.
next:
  text: Install without Docker
  link: /self-hosting/install-without-docker
---

# Install CapacityLens

## Choose instructions for your release

The published `v0.75.0-alpha.1` uses the release archive. Follow the [v0.75.0-alpha.1 release notes](https://github.com/Kevinjohn/capacitylens/releases/tag/v0.75.0-alpha.1)
and the [installation guide as shipped with that tag](https://github.com/Kevinjohn/capacitylens/blob/v0.75.0-alpha.1/docs-src/self-hosting/install.md).

The current source installs from a repository clone. Use the native and Compose guides on this
site for release tags that document those methods. Check the chosen tag's release notes before
installing or upgrading.

## Host requirements

The current server is one AdonisJS process. It serves the web app and API and stores its data
in one SQLite database.

You need a Linux host, Git, Node 24.19.0 or later within the 24.x line, a persistent data
directory and a public HTTPS address. A background process runs as a dedicated site user; keep the
database and backup directory outside the clone under that user's access. Managed platforms can
follow [Deploy on a managed host](/self-hosting/managed-vps/).

Whoever manages your hosting follows the steps in
[Install without Docker](/self-hosting/install-without-docker): clone at a tag,
`pnpm install --frozen-lockfile`, `pnpm run build`, then run under a process manager behind an
HTTPS proxy. The steps end by printing a one-time setup link. An operator who is also the Owner
opens it in a browser; otherwise the operator sends it privately to the Owner, who opens it. First
sign-in and company naming then happen in the browser, without stopping the service. Hosting
maintenance, backups and upgrades stay with that operator.

Use a TLS proxy on the same machine, forwarding to the loopback listener; see
[TLS and networking](/self-hosting/tls-and-networking). A proxy in a separate container or on a
separate machine is not supported for this installation. [Docker Compose support](/self-hosting/install-with-docker)
covers releases that publish Compose images.
