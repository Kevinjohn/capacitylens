# CapacityLens repository guidance

Read this file with [DECISIONS.md](DECISIONS.md) and the official AdonisJS documentation for framework conventions and APIs. Follow the framework wherever it has an answer; a difference from it is a numbered departure, decided in an issue before the code that needs it, and an item the [conventions checklist](https://github.com/Kevinjohn/oss-adonisjs-code-conventions/blob/main/adonisjs/checklist.md) marks as a law has none that lasts; the owner rules only when it changes behaviour users see, scope, a public interface or data. This file records only repository-specific requirements.

## Scope and architecture

- Make the smallest complete change within the accepted issue or plan. Keep unrelated cleanup and speculative features, helpers or modes for future issues out.
- CapacityLens is a week-granularity, **forward-looking** capacity scheduler for small, tactical agencies (typically a lean core of ~3–20 permanent staff plus rotating freelancers, contractors and placeholders) at the stage before Float, Harvest, Runn or Productive are worth the licence fee.
- Graduating to paid SaaS tools at ~20–30+ permanent staff is expected. Do not propose or add budgets, timesheets, hourly billing, rate cards, task/ticket tracking, HRIS sync, two-way calendar sync or mobile scheduling to retain larger teams.
- Rotating freelancers, contractors and placeholders are a first-class use case, not an edge case. Keep contractor visibility lightweight (date ranges and daily/percentage capacity) without coupling it to billing or HR systems.
- Data is small: a handful of admins and tens to low hundreds of rows. Hour-by-hour workflows are a non-goal. Cross-session concurrency, same-millisecond races between overlapping clicks or reloads, and atomic multi-query UI snapshots are out of scope unless an issue explicitly asks for them.
- Prefer standard framework and library primitives (such as separate TanStack `useQuery` keys with `invalidateQueries`, and standard Lucid/Vine behaviour) over custom cache-patching, ref-synchronised query keys, or manual cancellation and reconciliation state machines. If a straightforward feature starts requiring custom `useLayoutEffect` ref-tracking, manual query cancellation or multi-step timing tests, step back and simplify the abstraction instead of patching the edge cases.
- The AdonisJS backend lives in `apps/backend`, the SPA in `apps/frontend`, and `packages/shared` is the pure domain and wire-contract package. Keep backend code out of shared.
- SQLite is the supported product database. One application process owns one database file and a pool of one connection; do not add a second writer, PostgreSQL support or nested package transactions.
- Keep network and mail work outside database transactions. Use explicit transaction handles for product writes and preserve the operation's authorisation, audit and failure ordering.
- Every scoped row carries its company id. The server independently authorises every company read and write; client scoping is not authorisation.
- Before changing allocations, capacity, utilisation or working days, read [Scheduling invariants](DECISIONS.md#scheduling-invariants); those rules are authoritative.
- Activity kind is required; only project activities carry project or phase ids. Colours use preset swatches, and a person's colour derives from discipline.
- Ordinary writes reject invalid supplied input; nothing is repaired on the way in. Import accepts only this product's own export, atomically, and rejects anything else. Scheduling data is never persisted in the browser; failed requests remain visible and retryable. The one exception is an optimistic planning edit refused with 409 for a stale revision: it reverts and refreshes without a notice.

## Identity, security and data

- Account Kit owns accounts: password sign-in, registration, address confirmation, password change and reset, emailed invitations and sessions; its Account Admission companion package owns admission. CapacityLens owns company membership, roles, the member/resource link, the permission keys, the access-control services and every screen that renders a kit outcome. The Access Control package owns the Bouncer abilities for each permission key; CapacityLens has no policies of its own. Do not re-implement a kit capability in the product. Password sign-in is the only method; there are no identity providers.
- Before changing admission, invitations, first-company setup or the demo command, read the admission, invitation, first-identity and development bootstrap rules in [Accounts, admission and security](DECISIONS.md#accounts-admission-and-security) and the stories under `user-stories/installation`, `user-stories/team` and `user-stories/account`. Admission is configured in `apps/backend/config/admission.ts`.
- Sessions use the kit's database registry with a 14-day idle expiry and a 90-day absolute expiry; a password change or reset ends every session. Ownership transfer, whole-company import and company-wide people anonymisation each require an action-specific password confirmation; individual resource anonymisation uses its Owner/Admin authority and ordinary confirmation. There is no time-based freshness window, no breached-password lookup (new passwords are screened offline only) and no custom hashing. Production requires an HTTPS public URL.
- Keep one Owner per company; ownership transfer is one atomic transaction. View as member is a read-only projection; every write under it is refused server-side.
- Never weaken server authorisation because the UI hides an action. Never persist, log or replay password-reset or invitation bearers.
- Surface data-path errors. Never add empty catches or silently replace API failures with browser persistence.
- Before the first release the migrations, one per table, are edited in place; released migrations remain append-only and run through Lucid; `app:upgrade` backs up before migrating. There is no checksum ledger and no fixture compatibility suite. Retain the privacy, anonymisation and backup behaviour recorded in `DECISIONS.md`.

## Frontend and documentation

- Give icon-only buttons accessible names. Use native `title` for simple hover hints; use the local Base UI tooltip only for styled, delayed or keyboard-accessible rich content. Use the shared z-index tokens for global layers.
- Every table or management list rendered to the frontend must be paginated at 25 rows per page by default (hiding the pagination bar when everything fits on one page), pair with search that resets to page 1, and keep a deterministic domain order with an ID tie-breaker. Any list not served from the planning slice must also be server-paginated and server-searched.
- Local UI primitives are source-owned. Before updating one from shadcn, inspect the dry-run diff and preserve documented local behaviour.
- Follow `docs-src/reference/code-standards.md` for names, errors, comments and TSDoc; lint and Prettier own the rest.
- Use the words in [code_convention_terminology.md](code_convention_terminology.md): one word per concept, and framework words only for the framework concept; `pnpm run policy:terminology` fails on a rejected synonym.
- Follow `docs-src/reference/adonisjs-conventions.md` for backend layout, file names, framework vocabulary and per-layer rules.
- `DECISIONS.md` records the owner's product rules and the framework departures still open. Where it and the code disagree, raise it; do not assume either is right. Behaviour detail belongs in the user stories and tests, not there. User-facing documentation is sourced from `docs-src/`; `docs/` is build output and is not committed, so run `pnpm run docs:build` to check a change. Update affected stories and their guide links when user-visible behaviour changes.
- Use fictional DC/Marvel identities in demo data, examples and tests; never use a real customer or colleague's name.
- Do not publish AI/provider/model attribution or credentials in repository content, screenshots, commits or pull requests.

## Working and delivery rules

- Never commit task work on `main`. Fetch `origin/main` and create a unique feature branch from it. Use a sibling worktree when more than one change is in progress at the same time, and resume existing work in the worktree it was started in. Target `main` for pull requests.
- Base a pull request on another open pull request's branch only when it needs that change's code; independent changes each branch from `main`. The required check runs only for pull requests that target `main`, and changing a pull request's base does not start it.
- Land a stack by merging each pull request into its base branch from the top down, then merging the bottom one into `main` after its checks pass. Do not merge a stack bottom-up.
- Record new implementation, design or investigation plans in a GitHub issue; do not add repository Markdown plans. Keep settled scope and existing plans authoritative.
- Use the Node version in `.nvmrc` and `pnpm` for JavaScript package operations. Do not use npm, npx or yarn.
- Run focused checks while implementing: `pnpm run check:changed --static origin/<base>` plus the change's focused tests. The submission gate (`pnpm run gate:all` plus `pnpm run e2e`) runs on GitHub, not locally: the pull request's checks, then one `Validation` run with `full=true` for each batch of changes, unless the accepted scope defines a narrower required gate. Do not add fixed file-size, test-size, coverage-floor or suppression-ratchet requirements; a mechanical check is added only for a rule the owner has set or to protect a concrete invariant that experience has shown needs it. Do not run Docker for routine work.
- Cap review and audit passes to one pass per pull request unless the owner asks for another, and run `Validation` (`full=true`) once when the pull request is ready rather than after every intermediate tweak. Treat low-severity theoretical races and same-round-trip edge cases as out of scope rather than adding code or tests for them.
- Commit each feature change with `git commit -s`. Never push task commits to `main`; publish a ready pull request only after review and required checks.
- Decide implementation questions yourself and record the choice in the pull request. Ask the owner only about product decisions: behaviour users see, scope, public interfaces, breaking changes and data loss.
- A pull request stays open until the owner explicitly authorises merging that specific pull request. Preserve unrelated work; never rewrite history without explicit authorisation.
- The repository is the distribution: clone, install, build, run. Docker is a release output only: images are built, smoke-tested and published when a release is tagged, and no Docker work runs on pull requests or pushes to `main`. Do not add a distribution channel, packaging format or platform build to cover a case nobody asked for; a new one needs an owner decision recorded in `DECISIONS.md` first.
- Do not build or run Docker images or alter Dockerfiles, Compose, Docker workflows or Docker tests unless the task explicitly authorises that Docker work.
- Before public delivery, inspect all outgoing text and metadata for privacy, secrets and the public naming restrictions in the global instructions.
