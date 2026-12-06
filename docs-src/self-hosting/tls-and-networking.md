---
title: TLS and networking
description: Terminate TLS at a trusted public edge and keep the CapacityLens application listener private.
---

# TLS and networking

Terminate public HTTPS at the host's trusted edge proxy. The AdonisJS application listens on a
private interface and serves both the web app and API. Internal TLS generation and renewal are not
part of the current application. Do not expose the application port directly to the internet.

Set both `APP_URL` and `CAPACITYLENS_PUBLIC_URL` to the exact public HTTPS origin. The proxy must
forward the original host and overwrite the forwarded client address headers. Set
`CAPACITYLENS_TRUST_PROXY_HEADERS=1` only when the application listener accepts connections solely
from that trusted proxy. The application trusts forwarded headers from loopback connections only,
so the proxy must run on the same host. The repository's `packaging/release/` folder has Caddy and nginx examples; review them
for your hostname, certificate paths and network before installation.

For the native installation, a proxy on a separate machine or in a separate container is not
supported: every client behind it would share the proxy's request-limit budget. The
[Docker Compose stack](/self-hosting/install-with-docker) is the exception: its API trusts forwarded
headers only from the private Compose network. Use a same-machine proxy that connects over loopback; do not widen trust to arbitrary
forwarded headers.

## Caddy

Add the block from `packaging/release/Caddyfile.example` to `/etc/caddy/Caddyfile` with your
hostname, then reload Caddy. Caddy obtains and renews public
certificates and proxies the whole site to the loopback application listener. Caddy sends the
one-year HSTS header on every HTTPS response, its own errors included, and drops the copy the
application sends, so each response carries exactly one. If you add access
logging, exclude password reset, address confirmation and legacy invitation paths.

## nginx

Use `packaging/release/capacitylens.nginx.conf` as a complete site file. Replace the hostname and
certificate paths, run `nginx -t`, then reload nginx. The file serves static assets from the
built `apps/backend/build/public` directory and proxies API and `/health/` requests to the local backend.
It sends the application's HSTS header for every HTTPS response and drops the application's own
copy from proxied responses, so each response carries exactly one, and declares UTF-8 for the
text it serves. On plain HTTP it redirects
page requests to HTTPS and refuses `/api/` and `/health/` requests with `421` rather than
redirecting them, so a client misconfigured for HTTP fails instead of sending data in the clear.
Emailed links carry their secret in the URL fragment, which never reaches the proxy, so access
logs need no exclusions. Do not add a second proxy
hop that appends untrusted `X-Forwarded-*` values.

## Listener and firewall

The example binds to `127.0.0.1:8787`. Permit inbound public traffic only to the edge's
HTTPS port (and HTTP only when used for HTTPS redirection). Keep the application listener and the
SQLite/backup directories private to the host.

Check `/health/live` and `/health/ready` through the intended proxy after changing networking. See
[Monitoring](/self-hosting/monitoring) for their distinct meanings.
