# Roadmap

A lightweight, every-two-weeks signpost for CapacityLens starting w/c 4 January 2027. Not a
schedule or commitment — just a working order of priorities that can shift as needed. For
deliberate boundaries and standing product choices, see [specs/decisions.md](specs/decisions.md).

Currently at **`0.104.1-beta`** on AdonisJS 7, React, and SQLite, shipping single-image Docker
releases and pre-built Linux `x64`/`arm64` release tarballs.

## 2027-01-04 – 2027-01-17 · VitePress removal and feedback integration

- Migrate the documentation site from `vitepress@1.6.4` to Astro Starlight so docs align on Vite 8 +
  Rolldown, retire Vue and the Vite 6 graph, and simplify the standalone `file://` build
  ([#2924](https://github.com/Kevinjohn/capacitylens/issues/2924)).
- Review remaining `pnpm` overrides and pinned dependency ranges
  ([#2686](https://github.com/Kevinjohn/capacitylens/issues/2686)).
- Fold in early beta feedback, publish third-party directory listings
  ([#2043](https://github.com/Kevinjohn/capacitylens/issues/2043)), and finish Docker smoke port
  diagnostics ([#2944](https://github.com/Kevinjohn/capacitylens/pull/2944)).

## 2027-01-18 – 2027-01-31 · CSV / spreadsheet importer

- Decide on relaxing the JSON-only import rule in `specs/decisions.md`, then ship CSV import for
  people, clients, and projects with dry-run validation and updated guides
  ([#2809](https://github.com/Kevinjohn/capacitylens/issues/2809)).

## 2027-02-01 – 2027-02-14 · Multi-company and multi-lingual support

- Lift the single-company gate, add a sidebar company switcher, and re-verify masquerade,
  export/import, diagnostics, and admission isolation across multiple companies
  ([#2635](https://github.com/Kevinjohn/capacitylens/issues/2635)).
- Ship multi-lingual support with a second language, an installation-default language setting from
  the environment, and language selection on company setup
  ([#2003](https://github.com/Kevinjohn/capacitylens/issues/2003)).

## 2027-02-15 – 2027-02-28 · Optional PostgreSQL 16 support

- Complete and release optional PostgreSQL 16 support across all six waves
  ([#2808](https://github.com/Kevinjohn/capacitylens/issues/2808), waves
  [#2857](https://github.com/Kevinjohn/capacitylens/issues/2857)–[#2863](https://github.com/Kevinjohn/capacitylens/issues/2863)):
  database configuration and isolated test harness, portable migrations and constraints, portable
  queries and operator commands, transaction and concurrency guarantees, dual-engine CI and browser
  journeys, and operator documentation. SQLite stays the zero-configuration default.

## 2027-03-01 – 2027-03-14 · Beta stabilisation and `v1.0.0`

- Feature-freeze and shake out real-world agency usage, Docker and native tarball installs, SQLite
  and PostgreSQL runs, and in-place `app:upgrade` paths.
- Cut `v1.0.0` once fresh-install beta assumptions can give way to supported in-place upgrades.

## Deferred

- **Social sign-in via Account Kit + AdonisJS Ally**
  ([#1564](https://github.com/Kevinjohn/capacitylens/issues/1564)) — Deferred; password sign-in only
  for now.

## Deliberately out of scope

Budgets, timesheets, tasks or tickets, hour-level scheduling, mobile scheduling, multi-instance
clustering, and paid or hosted tiers. See
[What is CapacityLens?](specs/docs/getting-started/what-is-capacitylens.md) and
[specs/decisions.md](specs/decisions.md).
