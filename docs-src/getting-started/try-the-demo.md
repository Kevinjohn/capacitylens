---
title: Try the demo
description: See CapacityLens running with demo data in about two minutes, using a disposable local server.
---

# Try the demo

Run a fictional agency's schedule on your own machine. The command starts the full server and web
app with disposable SQLite storage. Schedule changes survive refresh and reset when you restart
the command. Display preferences may stay in your browser. To keep real data, [install CapacityLens](/self-hosting/install) instead.

Use [Node.js](https://nodejs.org) 24 (24.19.0 or newer within 24.x; check with
`node --version`) and install [pnpm](https://pnpm.io/installation) before continuing. Node 26
(26.9.0 or newer within 26.x) remains an experimental, best-effort option, as described in
[CONTRIBUTING](https://github.com/Kevinjohn/capacitylens/blob/main/CONTRIBUTING.md).
[Node 25 and later do not bundle Corepack](https://nodejs.org/download/release/v25.8.0/docs/api/corepack.html),
so do not assume the Node installation supplies pnpm.

## Run it

1. Clone the repository, check out a release and install dependencies:

   ```bash
   git clone https://github.com/Kevinjohn/capacitylens.git
   cd capacitylens
   git checkout vX.Y.Z
   pnpm install --frozen-lockfile
   ```

   Replace `vX.Y.Z` with the newest tag on the
   [releases page](https://github.com/Kevinjohn/capacitylens/releases/latest). Otherwise you run
   unreleased changes on `main`.

2. Start the demo:

   ```bash
   pnpm run dev:demo
   ```

3. Open the address printed when the demo is ready. Sign in with the development email and
   password printed alongside it. The demo company opens automatically.

No setup link or `.env` file is needed. The command creates its disposable database locally.

## Explore the demo company

The schedule opens with people, clients, projects and bookings already in place. The development
identity is its Owner, so the same server permissions and password confirmations apply.

![The Schedule view with people grouped by discipline, allocation bars, over-allocated days in red, utilisation percentages, a holiday block and placeholder rows](../screenshots/flows/schedule.jpg)

## Try these first

<div class="steps">

1. ![The open schedule filter row with person search on the left and the remaining controls grouped on the right](../screenshots/flows/schedule_filters_open.png)

   **Open the filters.** Select **Show filters** at the far right of the Schedule toolbar.

2. ![The Schedule filtered to a project, with Clear Filters active in red](../screenshots/flows/schedule_filter_project.png)

   **Filter to a project.** Open **All projects** and choose one. **Clear Filters** turns red
   while the view is narrowed.

3. ![A project filter with Show unallocated selected and Diana Prince shown dimmed](../screenshots/flows/schedule_filter_unallocated.png)

   **See who is free.** Select **Show unallocated**. People without work on that project return
   as dimmed rows.

4. **Move some work.** Select **Clear Filters**, then drag a booking to another week and watch the
   [utilisation](/reference/glossary#utilisation) percentage update.

5. **Zoom out.** Change **Weeks visible** from two weeks to four or six.

</div>

## Prepare list captures

On a checkout that includes the capture launcher, run `pnpm run dev:demo:capture` to start a
disposable demo with additional fictional planning and Team access records for screenshots of
paginated lists. Sign in as the printed Owner. The capture accounts have unknown passwords and
the launcher disables mail. Restart the launcher to restore the starting dataset.

<span id="what-s-next"></span>

Next: [Install CapacityLens](/self-hosting/install) — keep real data with real sign-in.
