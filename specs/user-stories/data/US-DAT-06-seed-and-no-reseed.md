# US-DAT-06 — Explore disposable demo data

As an evaluator, I want to explore a demo company on the real server so that I can try the same planning and permission behaviour as an installation.

**Status:** Demo
**Access:** Evaluator running an installed checkout or the published Docker image. Startup output includes the demo Owner sign-in.
**Entry:** `pnpm run dev:demo` in a checkout, or the disposable Docker command in the Docker guide → sign in → demo company
**Documentation:** [Try the demo](../../docs/getting-started/try-the-demo.md) · [Disposable Docker demo](../../docs/self-hosting/install-with-docker.md#install-with-docker)
**Source:** [dev-demo.mjs](../../../scripts/dev/dev-demo.mjs); [disposable_demo_service.ts](../../../apps/backend/app/services/disposable_demo_service.ts)

## Acceptance criteria

- Run from a checkout with the documented Node and pnpm prerequisites and frozen dependencies installed. The command starts the full stack with one fictional company with 37 people across seven disciplines, placeholders, three partner studios, four clients with one colour each, nine weeks of work, time off and annual closures on disposable SQLite storage and prints the local URL and development credentials after readiness. A permanent person carries a main project with a smaller thread beside it, freelancers on one engagement are booked onto it full time, each project in delivery has one project manager and free days stay visible. Work, time off and availability dates follow the current week. Annual closures keep their real calendar dates. The initial schedule leaves those dates unbooked and keeps the surrounding work in place. The launcher clears mail and backup configuration for the demo.
- Planning changes survive refresh within the same launch. Restarting the checkout launcher or Docker container creates fresh planning data. Browser display preferences can persist across launches.
- To run without cloning the repository, use the Docker guide's `docker run --rm -p 8080:8787 -e CAPACITYLENS_DEMO=1 -e PORT=8787 ghcr.io/kevinjohn/capacitylens:vX.Y.Z` command. Open `http://localhost:8080` and use the credentials printed by the container. Demo mode refuses a configured persistent database path; the disposable database is removed when the container exits.
- Normal development and installation never automatically grant company ownership or add demo data.
- Preparation and seeding refuse production and nonempty company or membership storage. Seeding independently requires the admitted development identity.
- Demo rows, the Owner membership, planning revision and initialisation audit commit together.

Try [finding room for an extra day on Project Watchtower](US-DAT-10-demo-capacity.md).
For a larger dataset used to capture paginated screens, see [Prepare a populated demo for list captures](US-DAT-09-demo-capture.md).

## User flow

```mermaid
flowchart TD
  command["Run pnpm run dev:demo from an installed checkout, or CAPACITYLENS_DEMO=1 in the documented Docker image"] --> outcome{"Does the terminal print Demo ready?"}
  outcome -->|Yes| ready["Read the printed URL and sign-in"]
  outcome -->|No| failed["Read the startup error and correct it before retrying"]
  ready --> signin["Sign in as the development Owner"]
  signin --> company["Explore the demo company with 37 people across seven disciplines"]
  company --> refresh["Refresh retains planning changes in this launch"]
  company --> restart["Restart creates fresh planning data; browser preferences can persist"]
```

## Code flow

```mermaid
flowchart TD
  launch{"How is the demo started?"} -->|Installed checkout| local["dev-demo invokes runDevelopmentStack"]
  launch -->|Published image| container["runContainerEntrypoint calls buildDemoEnvironment"]
  container -->|Persistent database configured| early
  container -->|Disposable path| migration["Run migrations, demo:prepare and demo:seed against disposable SQLite"]
  migration -->|Success| startup["Print URL and sign-in; start built server"]
  migration -->|Failure| containerCleanup["Entrypoint removes its temporary demo directory in finally"]
  startup -->|Server exits| containerCleanup
  startup --> data
  local --> ports["Check API and web ports"]
  ports -->|In use| early["Exit with a startup error"]
  ports -->|Free| storage["Allocate a fresh temporary .demo.db path and set the demo environment with mail and backups disabled"]
  storage --> setup["Build shared package; migrate; run demo:prepare then demo:seed with disposable-path checks"]
  setup --> seed["Prepare admitted dev identity and seed 37-person company graph, Owner grant, revision and company.initialized audit"]
  seed --> api["Start API and wait for /health/ready"]
  api --> web["Start web server and wait for proxied /health/ready"]
  web --> ready["Print demo URL and development Owner sign-in"]
  ready --> data["Use the normal server-backed planning path for this run"]
  setup -->|Preparation failed| stop["Shutdown attempts to terminate this invocation's process trees"]
  api -->|Probe failed| stop
  web -->|Probe failed| stop
  data -->|Exit| stop
  stop -->|Process exit verified| cleanup["Remove this invocation's disposable storage"]
  stop -->|Exit unverified| retain["Report and retain its storage"]
```

**Code references:** [Docker demo instructions](../../docs/self-hosting/install-with-docker.md#install-with-docker) · [Container entrypoint](../../../scripts/release/docker/container-entrypoint.mjs) · [Disposable demo storage](../../../scripts/dev/disposableDemoStorage.mjs) · [37-person demo studio](../../../apps/backend/database/seed_data/demo_studio.ts) · [Display preferences](../../../apps/frontend/src/lib/displayPrefs.ts) · [dev-fullstack.mjs](../../../scripts/dev/dev-fullstack.mjs#L38) · [dev-fullstack.mjs](../../../scripts/dev/dev-fullstack.mjs#L61) · [dev-fullstack.mjs](../../../scripts/dev/dev-fullstack.mjs#L124) · [demo_prepare.ts](../../../apps/backend/commands/demo_prepare.ts#L12) · [demo_seed.ts](../../../apps/backend/commands/demo_seed.ts#L12) · [disposable_demo_service.ts](../../../apps/backend/app/services/disposable_demo_service.ts#L52) · [initial_company_access_service.ts](../../../apps/backend/app/services/initial_company_access_service.ts#L17) · [disposable_demo.spec.ts](../../../apps/backend/tests/functional/auth/disposable_demo.spec.ts#L109)
