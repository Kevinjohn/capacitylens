# Security policy

## Reporting a vulnerability

Use [GitHub private vulnerability reporting](https://github.com/Kevinjohn/capacitylens/security/advisories/new).
Do not disclose vulnerability details in an issue, discussion or pull request.

Include the affected version/commit, prerequisites, reproduction steps, impact and a minimal
proof-of-concept where safe. Remove real personal or production data.

If private reporting is unavailable, open a public issue titled “Security contact request” with no
technical details. A maintainer will establish a private channel.

## Response

This is a small project with no paid bounty program or guaranteed SLA. The maintainer aims to
acknowledge reports within five working days, validate them, coordinate a fix and publish an
advisory after a patched release is available. Reporters may request credit or anonymity.

Once a report or a dependency advisory is validated, the maintainer aims to release a fix within
these target times. They are best-effort goals for a small project, not a contractual SLA:

| Severity                            | Target remediation                    |
| ----------------------------------- | ------------------------------------- |
| Critical                            | 7 days                                |
| High                                | 14 days                               |
| Moderate                            | 30 days                               |
| Low, and routine dependency updates | 90 days or the next scheduled release |

Only the latest release and current `main` are supported. Older releases may not receive fixes.

## Scope

In scope: authentication/authorisation bypass, cross-company access, injection, stored/DOM XSS,
CSRF, session compromise, import/export attacks, destructive unauthorised actions, sensitive-data
exposure and meaningful dependency vulnerabilities in the shipped application.

Out of scope: denial of service requiring an already privileged operator, missing hardening on a
server not following the deployment guide, social engineering, and vulnerabilities solely in an
unsupported old release.

Self-hosters remain responsible for public-edge TLS, operating-system updates, secret management,
network access and choosing a backup/recovery policy appropriate to their data. Off-host copies are
recommended for disaster recovery but are optional. The published legacy archive and the current
repository use different deployment layouts. For current source, public TLS terminates at the
edge. The API hop uses HTTP over loopback on a native installation or over the private Compose
network. Keep that listener private and follow the guide for the chosen release.

The current threat model, control inventories and full OWASP ASVS 5.0.0 ledger are in
[`docs-src/security`](docs-src/security). They distinguish application guarantees from deployment controls
and list residual gaps; please include the relevant control/finding id in a report when possible.
