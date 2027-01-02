# US-DAT-06 — Explore disposable demo data

As an evaluator, I want to explore a demo company on the real server so that I can try the same planning and permission behaviour as an installation.

**Status:** Demo
**Access:** Evaluator running an installed checkout or the published Docker image. Startup output includes the demo Owner sign-in.
**Entry:** `pnpm run dev:demo` in a checkout, or the disposable Docker command in the Docker guide → sign in → demo company
**Documentation:** [Try the demo](../../docs/getting-started/try-the-demo.md) · [Disposable Docker demo](../../docs/self-hosting/install-with-docker.md)
**Source:** [dev-demo.mjs](../../../scripts/dev/dev-demo.mjs); [disposable_demo_service.ts](../../../apps/backend/app/services/disposable_demo_service.ts)

## Acceptance criteria

- Run from a checkout with the documented Node and pnpm prerequisites and frozen dependencies installed. The command starts the full stack with one fictional company with 37 people across seven disciplines, placeholders, three partner studios, four clients with one colour each, nine weeks of work, time off and annual closures on disposable SQLite storage and prints the local URL and development credentials after readiness. A permanent person carries a main project with a smaller thread beside it, freelancers on one engagement are booked onto it full time, each project in delivery has one project manager and free days stay visible. The launcher clears mail and backup configuration for the demo.
- On weekdays, Schedule opens on the current week. On Saturday or Sunday, it opens on the coming Monday. Work, time off and availability dates follow that starting week. Annual closures keep their real calendar dates. The initial schedule leaves those dates unbooked and keeps the surrounding work in place.
- **Today** still returns to the actual current week. Refreshing planning data in the background does not move the week someone has chosen.
- Planning changes survive refresh within the same launch. Restarting the checkout launcher or Docker container creates fresh planning data. Browser display preferences can persist across launches. Stopping the checkout launcher deletes its temporary database. If it cannot confirm that its processes have stopped, it keeps the database and prints where it is.
- To run without cloning the repository, use the [Docker guide's one-command demo](../../docs/self-hosting/install-with-docker.md#try-locally) for a supported architecture. The port binds to loopback with `-p 127.0.0.1:8787:8787`. Open the address printed by the container, `http://localhost:8787`, and use the credentials printed with it. Another port must be the same on both sides of `-p` and in `PORT`; sign-in is refused from any other address. Demo mode refuses a configured persistent database path; the disposable database is removed when the container exits.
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
