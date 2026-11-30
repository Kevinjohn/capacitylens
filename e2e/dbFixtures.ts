import { test as base, expect } from './fixtures'
import { ensureDbTestAdmin, resetServer } from './serverTestState'
import { startWorkerServer } from './workerServer'
import type { WorkerServer } from './workerServer'

const admin = { email: 'admin@admin.admin', password: 'auth-e2e-password-2026' }

type WorkerFixtures = { dbServer: WorkerServer }
type TestFixtures = { dbReset: void; dbAuthentication: void }

/** Database-backed specs each receive an isolated real API serving the built SPA, and a SQLite file. */
export const test = base.extend<TestFixtures, WorkerFixtures>({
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
   * Restores the company data before the test's browser context and request context exist.
   *
   * No request from the previous test can race the restore:
   * - one worker runs its tests one after another, and Playwright finishes a test's teardown,
   *   which closes its `context`, its pages and its `request` context, before the next test's
   *   fixtures start;
   * - `newObservedContext` closes the secondary contexts it opened in that same teardown;
   * - the default `context` and the `request` fixture read `baseURL`, which waits for this
   *   fixture, so the current test opens nothing before the restore;
   * - any browser context still open at this point outlived its test, so it is closed first.
   *
   * Closing a context ends its requests on the browser side. A handler the server had already
   * started keeps running; the restore's `BEGIN IMMEDIATE` waits for a write transaction it holds.
   */
  dbReset: [
    async ({ browser, dbServer }, use) => {
      await Promise.all(browser.contexts().map((context) => context.close()))
      resetServer({ target: dbServer.target })
      await use()
    },
    { auto: true },
  ],
  baseURL: async ({ dbReset, dbServer }, use) => {
    void dbReset
    await use(dbServer.baseURL)
  },
  dbAuthentication: [
    async ({ dbServer, request, context }, use) => {
      ensureDbTestAdmin(dbServer.target)
      const apiSignIn = await request.post(`${dbServer.target.api}/api/v1/auth/sign-in`, {
        data: admin,
        headers: { 'sec-fetch-site': 'same-origin' },
      })
      expect(apiSignIn.status()).toBe(200)
      const browserSignIn = await context.request.post(
        `${dbServer.target.api}/api/v1/auth/sign-in`,
        {
          data: admin,
          headers: { 'sec-fetch-site': 'same-origin' },
        }
      )
      expect(browserSignIn.status()).toBe(200)
      await use()
    },
    { auto: true },
  ],
})

export { expect }
export type { APIRequestContext, Locator, Page } from './fixtures'
