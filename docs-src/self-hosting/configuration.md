---
title: Configuration
description: Configure the AdonisJS application, SQLite database, sign-in, mail, backups and trusted proxy.
---

# Configuration

Start from `packaging/release/capacitylens.env.example` in the repository. Keep the environment file
outside the clone, restrict its permissions, and never commit or log its contents.
Restart the single backend process after changing its environment.

## Runtime and database

| Setting | Purpose |
| --- | --- |
| `NODE_ENV` | Set to `production` for a deployed service. |
| `HOST`, `PORT` | Listener address and port. The supplied release example binds loopback on port 8787. |
| `APP_URL` | AdonisJS framework URL; also the public-origin fallback when `CAPACITYLENS_PUBLIC_URL` is unset. |
| `APP_KEY` | AdonisJS encryption key. Generate it from `apps/backend/build` with `node ace.js generate:key --show`; keep it stable and secret. |
| `CAPACITYLENS_DB` | SQLite database path. Put it in persistent storage outside the release. |
| `CAPACITYLENS_PUBLIC_URL` | Optional public-origin override shared by emailed links, cookies and transport security. Bare HTTP(S) origin only: no credentials, path, query or fragment. Production requires HTTPS; development/test allow HTTP only on `localhost`, `127.0.0.1` or `[::1]`. |

With the service stopped, run the database upgrade from the build directory as the service user
with its environment file. See [first start](/self-hosting/install-without-docker#_4-upgrade-the-database-and-start-the-service)
and [upgrades](/self-hosting/upgrades#upgrade-to-a-new-tag) for the commands. The application uses
one SQLite connection and one writer process per database file.

## Sign-in

Everyone signs in with an email address and password. Every persisted installation requires
sign-in. The first identity comes from a one-time setup link printed on the server:

```bash
node ace.js admission:bootstrap owner@example.com
```

Run it as the service user from `apps/backend/build` with the service environment. See
[the setup-link command](/self-hosting/install-without-docker#_5-open) for the complete invocation.
The person who accepts the link chooses a password, creates the company and becomes its Owner.
Everyone after that needs approval from an Owner or Admin: accepting their invitation records it,
and anyone else asks for it. Each installation serves one company.

Set `CAPACITYLENS_ALLOWED_EMAIL_DOMAINS` to a comma-separated list, for example
`example.com,example.org`, to also require one of those address domains. Unset, any invited address
may join.

Keep `CAPACITYLENS_ALLOW_OPEN_SIGN_UP` unset unless you want people to create their own accounts.
When it is on, email delivery is configured and the company exists, the sign-in screen offers
**Need an account? Create one**. The person enters a name and email address, then chooses a
password from the confirmation email; nobody is signed in until then. The server refuses open
sign-up until the first company exists. A person who signs up still needs a confirmed address and
approval from an Owner or Admin before joining. When no Owner or Admin can decide,
the operator can approve the account with `admission:approve`.

SQL audit records remain active for every installation; no setting disables them.

## Email

Set all of `CAPACITYLENS_MAIL_HOST`, `CAPACITYLENS_MAIL_PORT`, `CAPACITYLENS_MAIL_USER`,
`CAPACITYLENS_MAIL_PASSWORD` and `CAPACITYLENS_MAIL_FROM` to enable SMTP. Port 465 uses implicit
TLS; other ports use STARTTLS with certificate verification. Mail is required for normal use:
invitations, address confirmation and password resets are emailed. Without a host, sending an
invitation and open sign-up are refused, and no account notice is sent, such as the one after a
password change, password reset or account deletion.

## Backups

`CAPACITYLENS_BACKUP_DIR` enables an online SQLite backup at web-service startup and every 24
hours while it runs. Use a private local directory that does not contain the live database, writable only by the service user. Network filesystems and `file:` database URIs are unsupported. Leave it
unset only when you have an explicitly managed backup process. The old
`CAPACITYLENS_BACKUP_INTERVAL_MIN` setting is no longer used.

`CAPACITYLENS_BACKUP_KEEP` retains the newest READY bundles. The native service defaults to 48.
The Compose example file also sets 48. Compose supplies 7 if the value is unset or empty.
Supply a whole number from 1 to 10,000 when setting it explicitly. An invalid value stops the
server at startup. Pre-upgrade
bundles in the separate `pre-migration/` directory and reset archives are excluded from scheduled retention. Manual create uses `db:backup create`; run `db:backup prune` explicitly for manual retention. Check backup logs and
completed files separately from database readiness; see [Backups and restore](/self-hosting/backups-and-restore).

For the native installation, a proxy on a separate machine or in a separate container is not
supported: every client behind it would share the proxy's request-limit budget. The
[Docker Compose stack](/self-hosting/install-with-docker) is the exception: its API trusts forwarded
headers only from the private Compose network. Use a same-machine proxy that connects over loopback; do not widen trust to arbitrary
forwarded headers.

## Network and logging

Set `CAPACITYLENS_TRUST_PROXY_HEADERS=1` only when the application listener is reachable solely
through a trusted proxy on the same host that overwrites forwarded headers. The application then
trusts forwarded client address headers from loopback connections only. The Docker
Compose stack sets `private`, which also trusts peers on private networks (10.0.0.0/8,
172.16.0.0/12, 192.168.0.0/16 and fc00::/7); use it only when the listener is unreachable from
anything but the proxy on that network. Keep `APP_URL`
and `CAPACITYLENS_PUBLIC_URL` aligned with the browser-visible address. An HTTPS public URL makes
the application send a one-year HSTS header that covers subdomains and mark its cookies `Secure`;
an HTTP public URL sends no HSTS and uses plain cookies. Because the header covers subdomains, a
browser that visits CapacityLens refuses plain HTTP on every subdomain of its host for a year: give
CapacityLens its own hostname, such as `capacity.example.com`, rather than a domain whose other
subdomains still serve plain HTTP. The supplied nginx file sends the same HSTS header for the files
it serves itself and does not configure CSP reporting. Writes are accepted only from the `CAPACITYLENS_PUBLIC_URL`
origin and the origins listed in `CAPACITYLENS_CORS_ORIGIN`. List every other browser address
people use, such as an extra hostname, a LAN IP or a direct port. In production each listed origin
must use HTTPS, or neither the server nor a `node ace` command that boots the application starts. Listing an origin also allows credentialed
cross-origin requests from it.

`CAPACITYLENS_LOG=1` enables routine request-completion and structured password sign-in outcome
logs. Sign-in records identify success, credential failure or throttling and share the request's
`request_id`; they omit identity, network, user-agent and credential values. Sensitive
request/response values are redacted, and unexpected failures remain logged without their private
messages. Set
`CAPACITYLENS_RATE_LIMIT` to change the process-wide request limit; it is not a per-company
reservation. Supply a whole number from 0 to 1,000,000; production requires at least 1.
The default is 300 in production and disabled in development/test.
SMTP and test HTTP ports must be whole numbers from 1 to 65,535.
