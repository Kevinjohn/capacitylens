import { randomUUID } from 'node:crypto'
import { TEST_TOKEN_HEADER } from './drainProxy'
import { test as base, expect } from './fixtures'
import { configureTestToken, ensureDbTestAdmin, resetServer } from './serverTestState'
import { startWorkerServer } from './workerServer'
import type { WorkerServer } from './workerServer'

/** How long a reset waits for the previous test's requests; a request still running fails it. */
const drainTimeoutMs = 5_000
const admin = { email: 'admin@admin.admin', password: 'auth-e2e-password-2026' }

type WorkerFixtures = { dbServer: WorkerServer }
type TestFixtures = {
  /** Whether the test starts signed in as the seeded company owner; set false for sign-in and multi-role specs. */
  authenticated: boolean
  /** This test's token, which every request it sends to the worker's API carries. */
  dbReset: string
  dbAuthentication: void
}

/** Every browser spec receives an isolated real API serving the built SPA and its own SQLite file. */
export const test = base.extend<TestFixtures, WorkerFixtures>({
  authenticated: [true, { option: true }],
  dbServer: [
    // This worker's server is independent of Playwright's browser and request fixtures.
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      const server = await startWorkerServer()
      try {
        await use(server)
      } finally {
        await server.stop()
      }
    },
    { scope: 'worker', timeout: 180_000 },
  ],
  /**
   * Restores the company data once nothing from the previous test can still reach the API, and
   * before the test's browser context and request context exist.
   *
   * No request from the previous test can race the restore:
   * - one worker runs its tests one after another, and Playwright finishes a test's teardown,
   *   which closes its `context`, its pages and its `request` context, before the next test's
   *   fixtures start; `newObservedContext` closes the secondary contexts it opened in that same
   *   teardown, and any browser context still open here outlived its test and is closed first;
   * - the worker's proxy then switches to this test's token, so from that moment it refuses any
   *   request carrying the previous test's, including one whose bytes are still on their way;
   * - closing a context ends its requests only on the browser side, so the restore then waits for
   *   the proxy to drain: every request it admitted has been answered by the API, even one whose
   *   browser had already gone, and a request still running fails the test by name;
   * - the default `context`, the `request` fixture and `newObservedContext` read `baseURL` and
   *   `extraHTTPHeaders`, which wait for this fixture, so the current test sends nothing before
   *   the restore, and everything it sends afterwards carries its token.
   */
  dbReset: [
    async ({ browser, dbServer }, use) => {
      await Promise.all(browser.contexts().map((context) => context.close()))
      const token = randomUUID()
      configureTestToken(token)
      dbServer.proxy.setTestToken(token)
      await dbServer.proxy.waitForDrain(drainTimeoutMs)
      resetServer({ target: dbServer.target })
      await use(token)
    },
    { auto: true },
  ],
  baseURL: async ({ dbReset, dbServer }, use) => {
    void dbReset
    await use(dbServer.baseURL)
  },
  extraHTTPHeaders: async ({ dbReset, extraHTTPHeaders }, use) => {
    await use({ ...extraHTTPHeaders, [TEST_TOKEN_HEADER]: dbReset })
  },
  dbAuthentication: [
    async ({ dbServer, request, context, authenticated }, use) => {
      if (authenticated) {
        ensureDbTestAdmin(dbServer.target)
        const apiSignIn = await request.post(`${dbServer.target.api}/api/v1/auth/session`, {
          data: admin,
          headers: { 'sec-fetch-site': 'same-origin' },
        })
        expect(apiSignIn.status()).toBe(200)
        const browserSignIn = await context.request.post(
          `${dbServer.target.api}/api/v1/auth/session`,
          {
            data: admin,
            headers: { 'sec-fetch-site': 'same-origin' },
          }
        )
        expect(browserSignIn.status()).toBe(200)
      }
      await use()
    },
    { auto: true },
  ],
})

export { expect }
export type { APIRequestContext, Locator, Page } from './fixtures'
