---
title: Try the demo
description: See CapacityLens running with demo data in about two minutes, using a disposable local server.
---

Run a fictional agency's schedule on your own machine. With Docker on 64-bit x86,
[try the published beta in one command](/self-hosting/install-with-docker#try-locally).
On ARM64 or without Docker, follow the steps below to run the development version.

Both options use disposable SQLite storage. Schedule changes survive refresh and reset when you restart
the command. Display preferences may stay in your browser. To keep real data, [install CapacityLens](/self-hosting/install) instead.

## Run it

Install Git, [Node.js](https://nodejs.org) 24 (24.11.1 or later) and [pnpm](https://pnpm.io/installation) before
continuing. Check your Node version with `node --version`. Later major versions remain an
experimental, best-effort option, as described in
[CONTRIBUTING](https://github.com/Kevinjohn/capacitylens/blob/main/.github/CONTRIBUTING.md).
[Node 25 and later do not bundle Corepack](https://nodejs.org/download/release/v25.8.0/docs/api/corepack.html),
so do not assume the Node installation supplies pnpm.

1. Clone the repository and enter its folder.

   ```bash
   git clone https://github.com/Kevinjohn/capacitylens.git
   cd capacitylens
   ```

   This checks out the latest development code. To try a release, replace `vX.Y.Z` with a tag
   from the [releases page](https://github.com/Kevinjohn/capacitylens/releases/latest) and run
   `git checkout vX.Y.Z` before installing dependencies.

2. Install dependencies and start the demo.

   ```bash
   pnpm install --frozen-lockfile
   pnpm run dev:demo
   ```

3. Open the address printed when the demo is ready. Sign in with the development email and
   password printed alongside it. The demo company opens automatically. If **How CapacityLens
   works** appears, select **Got it** to continue.

No setup link or `.env` file is needed. The command creates its disposable database locally.

## Explore the demo company

The schedule opens with people, clients, projects and bookings already in place. On Saturday
and Sunday, the development demo opens on the coming Monday. Select **Today** to return to the
current week. You sign in as the Owner, so the usual permissions and password confirmations apply.

![The Schedule view with people grouped by discipline, allocation bars, over-allocated days in red, utilisation percentages, a holiday block and placeholder rows](../screenshots/flows/schedule.jpg)

## Find capacity for Project Watchtower

Suppose Project Watchtower needs another day of work. Start by checking who's already booked on
the project, then compare how much time people have across all their work.

<div class="steps">

1. ![The open Schedule filter row with person search on the left and filter controls on the right](../screenshots/flows/schedule_filters_open.png)

   On **Schedule**, select **Show filters**. Open **All projects** and choose
   **Queen Consolidated / Project Watchtower**.

2. ![A project filter with Show unallocated selected and Diana Prince shown in grayscale](../screenshots/flows/schedule_filter_unallocated.png)

   Turn on **Show unallocated** to bring back people with no Watchtower bookings in view. Their
   rows appear in grayscale and may still show bookings for other projects.

3. Select **Clear filters**, then open **Overview** from the sidebar and turn on
   **Has availability**. Compare the free days across the displayed weeks to find someone with
   enough time for the extra work.

4. To try editing the demo, return to **Schedule** and set **Weeks visible** to four weeks.
   Drag an existing booking by the middle of its bar to a later day on the same row, then
   select **Undo** to put it back.

</div>

## Prepare list captures

On a checkout that includes the capture launcher, run `pnpm run dev:demo:capture` to start a
disposable demo with additional fictional planning and Team access records for screenshots of
paginated lists. Sign in as the printed Owner. The capture accounts have unknown passwords and
the launcher disables mail. Restart the launcher to restore the starting dataset.

<span id="what-s-next"></span>

Next: [Install CapacityLens](/self-hosting/install) — keep real data with real sign-in.
