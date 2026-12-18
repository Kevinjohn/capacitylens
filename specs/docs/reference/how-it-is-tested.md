---
title: How CapacityLens is tested
description: The automated checks used to validate CapacityLens and what each one covers.
---

# How CapacityLens is tested

Contributor check commands are listed in [`CONTRIBUTING.md`](https://github.com/Kevinjohn/capacitylens/blob/main/.github/CONTRIBUTING.md).

The suites cover the frontend, backend and shared workspace packages.

| Suite | Tool | Covers |
| --- | --- | --- |
| App and shared unit tests | Vitest, Testing Library | Shared scheduling rules, the client store and React components |
| Backend tests | Japa | API behaviour, authorisation, SQLite, backups and sign-in |
| End-to-end tests | Playwright | Authenticated SQLite interaction checks and scheduler gestures in real browsers |
| Accessibility checks | axe, inside the end-to-end tests | Automated accessibility rules on key screens |
| Mutation checks | By hand, in review | Whether the tests for the changed code fail when that code is reverted or altered; see step 6 of [Contributing](https://github.com/Kevinjohn/capacitylens/blob/main/.github/CONTRIBUTING.md#your-first-change) |

## Limits of each suite

- Backup and upgrade tests cover supported databases and recovery behaviour.
- End-to-end tests run Chromium by default. WebKit and Firefox runs are opt-in, and run only the tests tagged `@engine`: those whose result can differ between engines, such as dragging, keyboard movement, focus, scrolling, native inputs and layout. Chromium runs every test.
- Every browser project exercises the real server. Each database-project worker starts its own API, on a free port, with its own SQLite database, and its API serves the production build of the app under the product's Content Security Policy; fixture resets preserve sign-ins and restore company data before authentication. The browser reaches each worker's API through a small proxy that counts the requests in flight. Every request a test sends carries that test's token, and from each reset on the proxy refuses any request carrying another, without passing it to the API. A reset runs only after the previous test's pages and browser contexts have closed, the proxy has switched to the next test's token and the API has answered every request the proxy let through, and before the next test opens any page, so no request from one test reaches the next test's data; a request still running after five seconds fails the test by name. The authentication project runs the app on a Vite development server.
- Database-project scenarios use authenticated sessions against SQLite; persisted server data is
  never available anonymously.
- The dedicated authenticated scheduler suite signs
  in through the real password session and verifies create, pointer move/resize, reassign,
  duplicate, repeat and delete with Undo/Redo against SQLite, one typed request per gesture, reload,
  acknowledgement-only refresh, stale-edit refusal and sign-out clearing. Only those real
  backend assertions establish authenticated scheduler-write coverage. The failure case injects
  a refused response; successful writes are never mocked.
- Planning-cache tests use controlled responses to check the write queue, revision ordering,
  unconfirmed writes and recovery after a failed read. A reply for a company the person has
  left must not replace the current company's data.
- Browser history tests cover recent booking and time-off changes. Undo and Redo send ordinary
  planning requests. Reloading clears the history. Imports, anonymisation and changes to
  company settings have no entry in it.
- SQLite tests check planning writes against stored rows. A booking or time-off deletion removes
  the row. Archiving a resource or catalogue item keeps it available for Restore. These checks
  cover different operations from the browser's Undo and Redo controls.

- Axe finds common problems such as missing names and low contrast. It does not replace testing
  with assistive technology.
- Mutation checks are done by hand on the code a change touches. No tool measures how well the
  tests detect changes to the rest of the code.

The repository README shows CI status, code coverage, CodeQL, OpenSSF Scorecard and OpenSSF
Baseline badges. See [Reviews and compliance](/security/reviews) for the current status of formal
security assessments for the beta series.
