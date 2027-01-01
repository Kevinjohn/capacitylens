---
title: TLS and networking
description: Terminate TLS at a trusted public edge and keep the CapacityLens application listener private.
---

Terminate public HTTPS at the host's trusted edge proxy. The AdonisJS application listens on a
private interface and serves both the web app and API. Internal TLS generation and renewal are not
part of the current application. Do not expose the application port directly to the internet.

Set both `APP_URL` and `CAPACITYLENS_PUBLIC_URL` to the exact public HTTPS origin. The proxy must
forward the original host and overwrite the forwarded client address headers. The repository's
`packaging/release/` folder has Caddy and nginx examples; review them for your hostname,
certificate paths and network before installation.

`CAPACITYLENS_TRUST_PROXY_HEADERS` names the peers whose forwarded client address and protocol
headers the application believes. Signed-in API requests are keyed by user, regardless of
forwarded address. Signed-out requests are keyed by the client address; without proxy trust, every
signed-out client behind a proxy shares the proxy's request-limit budget. Configure proxy trust
correctly so signed-out traffic is grouped by the originating client address.

| Proxy location                          | Setting                                                         | `HOST`                               |
| --------------------------------------- | --------------------------------------------------------------- | ------------------------------------ |
| Same machine, over loopback (expected)  | `1`                                                             | `127.0.0.1`                          |
| Separate machine or container           | The proxy's address or subnet, such as `10.0.4.12` or `10.0.4.0/24` | An interface the proxy can reach |
| Private network reachable only by proxy | `private`                                                       | An interface the proxy can reach     |

A list takes IP addresses and CIDR ranges separated by commas, such as `10.0.4.12, fd00:4::/64`.
Any other entry stops the server at start-up. So does a range that would trust every IPv4 or IPv6
peer: `/0`, or an IPv4 range written as IPv6 with a prefix below 97, such as `::ffff:10.0.0.0/96`.
Write IPv4 ranges in their ordinary form, such as `10.0.5.0/24`.

`private` trusts every loopback and private-network peer (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
and fc00::/7); prefer the narrowest list that covers your proxy, load balancer or tunnel.

Enable trust only when untrusted clients cannot reach the application listener directly: a
trusted peer can claim any client address. When the listener binds a non-loopback interface,
firewall it so only the listed proxy addresses can connect, and do not widen trust to arbitrary
forwarded headers. The proxy reaches the application over plain HTTP, so passwords and session
cookies cross that link unencrypted: keep a separate proxy on a private network you control, such
as a host-only interface, VPN or private VLAN. The [Docker Compose stack](/self-hosting/install-with-docker) sets `private`
and keeps its API on the private Compose network.

## Caddy

Add the block from `packaging/release/Caddyfile.example` to `/etc/caddy/Caddyfile` with your
hostname, then reload Caddy. Caddy obtains and renews public
certificates and proxies the whole site to the loopback application listener. Caddy sends the
one-year HSTS header on every HTTPS response, its own errors included, and drops the copy the
application sends, so each response carries exactly one. Emailed links carry their secret in the
URL fragment, so access logging needs no path exclusions.

## nginx

Use `packaging/release/capacitylens.nginx.conf` as a complete site file on the application's
machine. Replace the hostname and certificate paths, run `nginx -t`, then reload nginx. The file
serves static assets from the built `apps/backend/build/public` directory and proxies API and
`/health/` requests to the local backend, so a proxy on another machine forwards the whole site
instead, as the Caddy example does.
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
SQLite/backup directories private to the host. A proxy on another machine or in another container
needs the listener on an interface it can reach; allow inbound connections to that port only from
the addresses in `CAPACITYLENS_TRUST_PROXY_HEADERS`.

Check `/health/live` and `/health/ready` through the intended proxy after changing networking. See
[Monitoring](/self-hosting/monitoring) for their distinct meanings.
