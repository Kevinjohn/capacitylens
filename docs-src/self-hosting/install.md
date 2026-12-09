---
title: Install CapacityLens
description: Clone CapacityLens at a release tag, build it and run it on a Linux host.
next:
  text: Install without Docker
  link: /self-hosting/install-without-docker
---

# Install CapacityLens

CapacityLens `0.102.0-beta` is a fresh-install baseline. Install from a release tag on a Linux host
or with [Docker Compose](/self-hosting/install-with-docker). Upgrading an alpha or beta database is
not supported; [move planning to a fresh installation with a beta export](/self-hosting/upgrades#restore-beta-planning-into-a-fresh-installation).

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

Use a TLS proxy on the same machine, forwarding to the loopback listener. A proxy in a separate
container or on a separate machine is also supported when `CAPACITYLENS_TRUST_PROXY_HEADERS` lists
its address or subnet, or is `private`, a firewall lets only that proxy reach the application
listener, and the two connect over a private network, because that hop is plain HTTP; see [TLS and networking](/self-hosting/tls-and-networking). [Docker Compose support](/self-hosting/install-with-docker)
covers releases that publish Compose images.
