# CapacityLens

[![Validation including E2E](https://github.com/Kevinjohn/capacitylens/actions/workflows/validation.yml/badge.svg?branch=main)](https://github.com/Kevinjohn/capacitylens/actions/workflows/validation.yml?query=branch%3Amain)
[![Frontend coverage](https://codecov.io/gh/Kevinjohn/capacitylens/branch/main/graph/badge.svg?flag=frontend)](https://app.codecov.io/gh/Kevinjohn/capacitylens/tree/main/apps/frontend/src)
[![Backend coverage](https://codecov.io/gh/Kevinjohn/capacitylens/branch/main/graph/badge.svg?flag=backend)](https://app.codecov.io/gh/Kevinjohn/capacitylens/tree/main/apps/backend/app)
[![CodeQL](https://github.com/Kevinjohn/capacitylens/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/Kevinjohn/capacitylens/actions/workflows/codeql.yml?query=branch%3Amain)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/Kevinjohn/capacitylens/badge)](https://scorecard.dev/viewer/?uri=github.com/Kevinjohn/capacitylens)
[![OpenSSF Baseline](https://www.bestpractices.dev/projects/14555/baseline)](https://www.bestpractices.dev/projects/14555)
[![AdonisJS 7](https://img.shields.io/badge/AdonisJS-7-5a45ff)](https://adonisjs.com)
[![Node.js 24](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white)](.nvmrc)
[![license: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE.md)

> Beta (`0.103.0-beta`). Free and open source under [GPL-3.0-or-later](LICENSE.md). See the
> [latest release](https://github.com/Kevinjohn/capacitylens/releases/latest).

**Who's free in three weeks?**

Self-hosted resource-scheduling and capacity-planning:

- **One shared schedule** — people down the side, days across the top, work and time off in between
- **Instant overload visibility** — red days show who is over capacity before work is promised
- **Your own server, one SQLite file** — Linux + Node 24 + same-machine HTTPS proxy; Export JSON
  any time

<a href="specs/docs/screenshots/demo.mp4">
  <img alt="A 60-second walkthrough of the CapacityLens demo: the schedule scrolls through 37 people in seven disciplines, an over-capacity day shows in red, a tentative booking is reassigned to a colleague, a free week is booked by dragging across three days, the schedule zooms out to four weeks, the Resources list moves to its second page and is searched, a client, a project and a person are added, the new person is booked onto the new project, and the Overview shows free days per person for the weeks ahead." src="specs/docs/screenshots/demo.gif">
</a>

_60-second walkthrough recorded with fictional data ([demo](#try-it-in-two-minutes) ·
[install guide](https://kevinjohn.github.io/capacitylens/self-hosting/install.html) ·
[documentation](https://kevinjohn.github.io/capacitylens/))._

## Why it exists

Most small agencies know who is busy this week — it's two to six weeks out where things fall apart.
The answer lives in someone's head, a colour-coded spreadsheet, or a group chat at 5pm on a Friday.
Work gets promised to people who are already full, quiet capacity goes unsold, and someone finds out
about a new project the week before their holiday. CapacityLens puts the whole team's weeks ahead on
one screen so you can see who has room and move work before it becomes a problem.

## What you get

- **1 to 8 weeks at a glance** — filter by discipline, client, project or activity.
- **Early warnings** — over-capacity days in red, plus a 14-day warning for trouble off screen.
- **Unwon and tentative work** — tentative bookings, placeholders for unfilled roles, and external
  parties who do not count against team capacity.
- **Time off in the same picture** — individual time off, company closures, and start/end dates sit
  beside project bookings.
- **Utilisation overview** — see booked share and free days per person across the weeks ahead.
- **You own the data** — one SQLite file on your server, pre-migration backups via `app:upgrade`,
  and full JSON export at any time.

## What it deliberately isn't

- **Not a task tracker or billing tool.** No tickets, deadlines, budgets, timesheets or hour-level
  scheduling. If you need Jira, use Jira — this is the view you check _before_ you open Jira.
- **Not a spreadsheet importer.** You enter people, clients and projects in the app; JSON import
  moves data between CapacityLens installations.

## When to choose CapacityLens — and when not to

CapacityLens is small, opinionated software for the stage _before_ paid agency suites are worth the
cost.

**Choose CapacityLens when:**

- You run a small, tactical agency (typically a lean core of ~3–20 permanent staff supported by
  rotating freelancers, contractors or external partners).
- Per-seat SaaS pricing punishes your fluid roster — adding 10–15 rotating freelancers or
  placeholders shouldn't cost thousands a year.
- You want a **forward-looking** week-by-week view (_"if things stay the same, when will we have
  room?"_) without the setup tax of budgets, timesheets or task tracking.
- You have someone comfortable running a self-hosted server and want full ownership of your data
  with zero lock-in.

**Choose Float, Harvest, Runn, Productive or similar instead when:**

- You have ~20–30+ permanent staff and the paid features (budgets, timesheets, SSO, managed
  hosting, deep integrations) are genuinely worth the licence fee.
- Nobody on the team wants to maintain a self-hosted service.
- You need hour-level scheduling, task-level tracking, or two-way HRIS and calendar sync.

Outgrowing CapacityLens is a healthy outcome, not a failure. Export your data as JSON and graduate
cleanly when the time comes.

## Try it in two minutes

With Node 24, Git and [pnpm](https://pnpm.io/installation) installed, run the full app locally
with disposable demo data that resets on restart.

```bash
git clone https://github.com/Kevinjohn/capacitylens.git
cd capacitylens
pnpm install --frozen-lockfile
pnpm run dev:demo
```

Open the URL printed in your terminal and sign in with the development email and password shown
there. The [demo guide](https://kevinjohn.github.io/capacitylens/getting-started/try-the-demo.html)
walks through checking who's booked on a project and finding spare capacity across the team.

## Get started & self-hosting

| Your role                    | Start here                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Self-hosting / Ops**       | [Install CapacityLens](https://kevinjohn.github.io/capacitylens/self-hosting/install.html) ([Docker](https://kevinjohn.github.io/capacitylens/self-hosting/install-with-docker.html) · [native Linux](https://kevinjohn.github.io/capacitylens/self-hosting/install-without-docker.html) · [host requirements](https://kevinjohn.github.io/capacitylens/self-hosting/install.html#host-requirements)) |
| **Company Owner**            | [Set up your company](https://kevinjohn.github.io/capacitylens/owner/index.html)                                                                                                                                                                                                                                                                                                                      |
| **Admin / Studio Lead**      | [Add people, clients, projects and bookings](https://kevinjohn.github.io/capacitylens/admin/index.html)                                                                                                                                                                                                                                                                                               |
| **Team Member**              | [Accept your invitation and view your week](https://kevinjohn.github.io/capacitylens/using/index.html)                                                                                                                                                                                                                                                                                                |
| **Doing all of it yourself** | [The whole setup on one page](https://kevinjohn.github.io/capacitylens/getting-started/quick-start.html)                                                                                                                                                                                                                                                                                              |

For a native Linux install (Node 24, systemd and same-machine HTTPS proxy), download the pre-built
release tarball for your architecture (`x64` or `arm64`) from the GitHub Release — no source clone
or build toolchain required:

```bash
sudo mkdir -p /opt/capacitylens
curl -fsSL "https://github.com/Kevinjohn/capacitylens/releases/download/vX.Y.Z/capacitylens-vX.Y.Z-linux-x64.tar.gz" \
  | sudo tar -xz -C /opt/capacitylens
```

Then configure `.env`, run `node ace.js app:upgrade`, start the systemd service behind HTTPS, and
verify `GET /health/ready` returns HTTP 200 with `"isHealthy":true`. Operator guides cover
[configuration](https://kevinjohn.github.io/capacitylens/self-hosting/configuration.html),
[backups and restore](https://kevinjohn.github.io/capacitylens/self-hosting/backups-and-restore.html),
[upgrades](https://kevinjohn.github.io/capacitylens/self-hosting/upgrades.html),
[monitoring](https://kevinjohn.github.io/capacitylens/self-hosting/monitoring.html)
and [sign-in and access](https://kevinjohn.github.io/capacitylens/sign-in/index.html). Beta
starts from a fresh-install baseline — check
[Before you adopt](https://kevinjohn.github.io/capacitylens/getting-started/what-is-capacitylens.html#before-you-adopt).

## Architecture & contributing

React, TypeScript and Vite in the browser; AdonisJS 7 and Lucid over SQLite on the server (built on
the [`oss-adonisjs-*`](https://github.com/Kevinjohn/oss-adonisjs-account-kit) package suite); a
shared TypeScript domain package for scheduling rules.

### Where do I edit?

| To change…                                        | Edit                                                                              |
| ------------------------------------------------- | --------------------------------------------------------------------------------- |
| A screen, form or the schedule grid               | [`apps/frontend/`](apps/frontend/) (React SPA)                                    |
| An API route, authorisation, a migration or a job | [`apps/backend/`](apps/backend/) (AdonisJS server)                                |
| A scheduling or validation rule both sides share  | [`packages/shared/`](packages/shared/) (`src/domain/`, `src/lib/`)                |
| A user guide                                      | [`specs/docs/`](specs/docs/) (`docs/` is build output from `pnpm run docs:build`) |
| What a feature must do (acceptance criteria)      | [`specs/user-stories/`](specs/user-stories/README.md)                             |

## Where to go next

- **Docs**: [kevinjohn.github.io/capacitylens](https://kevinjohn.github.io/capacitylens/) ·
  [What is CapacityLens?](https://kevinjohn.github.io/capacitylens/getting-started/what-is-capacitylens.html) ·
  [Architecture](specs/docs/reference/architecture.md) ·
  [How it is tested](specs/docs/reference/how-it-is-tested.md)
- **User stories**: [specs/user-stories/README.md](specs/user-stories/README.md) — mechanical acceptance
  criteria and Mermaid diagrams.
- **Contributors & coding agents**: [CONTRIBUTING.md](CONTRIBUTING.md) · [AGENTS.md](AGENTS.md) ·
  [specs/decisions.md](specs/decisions.md) · [Terminology](code_convention_terminology.md)
- **Security & governance**: [SECURITY.md](SECURITY.md) ·
  [Reviews and compliance](specs/docs/security/reviews.md) ·
  [ASVS 5.0.0 ledger](specs/docs/security/owasp-asvs-5.0.0.md) · [GOVERNANCE.md](GOVERNANCE.md) ·
  [SUPPORT.md](SUPPORT.md) · [TRADEMARKS.md](TRADEMARKS.md)

## Licence

CapacityLens is [GPL-3.0-or-later](LICENSE.md). Product names and logos are covered separately in
[TRADEMARKS.md](TRADEMARKS.md).
