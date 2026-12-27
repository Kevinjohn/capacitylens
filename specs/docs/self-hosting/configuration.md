---
title: Configuration
description: Configure the AdonisJS application, SQLite database, sign-in, mail, backups and trusted proxy.
---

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
| `CAPACITYLENS_DEFAULT_LANGUAGE` | Optional installation starting UI language. Accepts any shipped locale code (`en` today) and defaults to `en`; an unsupported value stops the server at startup. Used on screens shown before a company exists, preselected on company setup, and stored by stopped-server recovery (`company:initialize`). Pre-company emails remain English until translated email templates exist. |

With the service stopped, run the database upgrade from the build directory as the service user
with its environment file. See [first start](/self-hosting/install-without-docker#4-upgrade-the-database-and-start-the-service)
and [upgrades](/self-hosting/upgrades#upgrade-to-a-new-tag) for the commands. The application uses
one SQLite connection and one writer process per database file.

## Sign-in

Everyone signs in with an email address and password. Every persisted installation requires
sign-in. The first identity comes from a one-time setup link printed on the server:

```bash
node ace.js admission:bootstrap owner@example.com
```

Run it as the service user from `apps/backend/build` with the service environment. See
[the setup-link command](/self-hosting/install-without-docker#5-open) for the complete invocation.
The person who accepts the link chooses a password, creates the company and becomes its Owner.
Everyone after that needs approval from an Owner or Admin: accepting their invitation records it,
and anyone else asks for it. An existing Owner can create another company with
`POST /api/v1/companies`; the app has no control for it yet. Anyone who belongs to more than one
company switches between them at the top of the sidebar.

Set `CAPACITYLENS_ALLOWED_EMAIL_DOMAINS` to a comma-separated list, for example
`example.com,example.org`, to also require one of those address domains. Unset, any invited address
may join.

Keep `CAPACITYLENS_ALLOW_OPEN_SIGN_UP` unset unless you want people to create their own accounts.
When it is on, email delivery is configured and the company exists, the sign-in screen offers
**Need an account? Create one**. The person enters a name and email address, then chooses a
password from the confirmation email; nobody is signed in until then. The server refuses open
sign-up until the first company exists. A person who signs up still needs a confirmed address and
approval from an Owner or Admin before joining. With more than one company, the person appears to
every company and the first decision applies to all of them; approving adds the person to the
approving company only. See [Approve new people](/admin/invite-teammates#approve-new-people).

When no Owner or Admin can decide, the operator can approve the account with `admission:approve`.
For someone who is not yet a member, use that command only while the installation has one company: it
does not choose a company, so with more than one the approved person cannot join any. To correct that,
withdraw the approval with `admission:revoke`. The person then appears under **Needs re-approval**,
where an Owner or Admin of the right company can approve them. The command refuses anyone who is
already a member; suspend them instead.

The same applies when an Owner or Admin approves someone before `CAPACITYLENS_ALLOWED_EMAIL_DOMAINS`
allows their address. With one company the person joins once the address is allowed. With more than
one they do not, and the server logs `ADMISSION_MEMBERSHIP_RETRY_COMPANY_UNKNOWN` when they check
their access. Allow the domain before anyone approves them.

SQL audit records remain active for every installation; no setting disables them.

## Email

Set all of `CAPACITYLENS_MAIL_HOST`, `CAPACITYLENS_MAIL_PORT`, `CAPACITYLENS_MAIL_USER`,
`CAPACITYLENS_MAIL_PASSWORD` and `CAPACITYLENS_MAIL_FROM` to enable SMTP. Port 465 uses implicit
TLS; other ports use STARTTLS with certificate verification. Mail is recommended for normal use:
invitations, address confirmation and password resets are emailed when configured. Without a host,
open sign-up and password resets are refused and no account notice is sent (such as after a password
change, password reset or account deletion), while creating or resending an invitation displays a
single-use copyable link in **Team & access** so an Owner or Admin can share it privately.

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

## Network and logging

`CAPACITYLENS_TRUST_PROXY_HEADERS` decides which peers' forwarded client address and protocol
headers are believed; unset trusts none. Set `1` only when the application listener is reachable
solely through a trusted proxy on the same host that overwrites forwarded headers: the application
then trusts loopback connections only. For a proxy on a separate machine or in a separate
container, list its addresses as IP addresses and CIDR ranges separated by commas, such as
`10.0.4.12, 10.0.5.0/24`; an entry that is not one stops the server at start-up. The Docker
Compose stack sets `private`, which trusts peers on private networks (10.0.0.0/8, 172.16.0.0/12,
192.168.0.0/16 and fc00::/7). Use a list or `private` only when a firewall keeps every other host
away from the listener and the proxy connects over a private network, because that hop is plain HTTP; see [TLS and networking](/self-hosting/tls-and-networking). Keep `APP_URL`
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
messages. The server returns a generated `X-Request-Id` even when routine logging is off.

Set `CAPACITYLENS_RATE_LIMIT` to a whole number from 0 to 1,000,000. Production requires at
least 1 and defaults to 300 requests per minute. Outside production, the default is 0, which
disables both budgets.

- Signed-in requests share a budget per user across addresses, including while viewing as a member.
  Signed-out requests share a budget per trusted client address.
- Import preview and apply, export, anonymisation and example data share a separate budget.
  Divide the configured limit by 15, round down and clamp the result to 1–20 requests per minute.
  The production default gives each user or signed-out address 20 such requests per minute.

Browsers on allowed origins can read `X-Request-Id`, `X-RateLimit-Limit` and
`X-RateLimit-Remaining`, plus `Retry-After` and `X-RateLimit-Reset` on 429 responses.

SMTP and test HTTP ports must be whole numbers from 1 to 65,535.
