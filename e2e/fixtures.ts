import { expect, test as base } from '@playwright/test'
import type {
  APIRequestContext,
  BrowserContext,
  BrowserContextOptions,
  Locator,
  Page,
} from '@playwright/test'
import { recordTestStart } from './browserTestKit'
import { createPageCoverageCollector } from './e2eCoverage'
import type { PageCoverageCollector } from './e2eCoverage'

export { expect, type APIRequestContext, type Locator, type Page }

type PageErrorObserver = { observePage: (page: Page) => void }
type CapacityLensFixtures = {
  testStart: void
  newObservedContext: (options?: BrowserContextOptions) => Promise<BrowserContext>
  pageErrorObserver: PageErrorObserver
  pageCoverageCollector: PageCoverageCollector
}

/**
 * WebKit refuses a fetch started while its document unloads and logs the refusal as a JavaScript
 * console error, which Playwright reports as a page error even when the application handles the
 * rejection. A same-origin request is never subject to an access-control check, so only that
 * shape is ignored; a cross-origin denial still fails the test.
 */
function isWebKitUnloadFetchRefusal(error: Error, page: Page, browserName: string): boolean {
  if (browserName !== 'webkit') return false
  // Playwright splits the message at its first colon, so the whole URL survives only in the stack.
  const url = /^Fetch API cannot load (\S+) due to access control checks\.$/.exec(
    error.stack?.split('\n', 1)[0] ?? ''
  )?.[1]
  return (
    url !== undefined &&
    URL.canParse(url) &&
    URL.canParse(page.url()) &&
    new URL(url).origin === new URL(page.url()).origin
  )
}

/**
 * Chromium reports no body for the app's planning mutation requests unless Playwright intercepts
 * them, and the request body is the only place the operation is named. A pass-through route makes
 * `postDataJSON()` available to every request listener and predicate.
 */
async function exposePlanningMutationBodies(context: BrowserContext) {
  await context.route('**/api/v1/companies/*/planning/mutations', (route) => route.fallback())
}

/** Every browser spec fails if application code raises on any page registered with the fixture. */
export const test = base.extend<CapacityLensFixtures>({
  // First, so the landing wait can count the setup below against the test's timeout.
  testStart: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use, testInfo) => {
      recordTestStart(testInfo)
      await use()
    },
    { auto: true },
  ],
  pageErrorObserver: [
    async ({ browserName }, use) => {
      const errors: Error[] = []
      const observedPages = new Map<Page, (error: Error) => void>()
      const observePage = (page: Page) => {
        if (observedPages.has(page)) return
        const recordError = (error: Error) => {
          if (!isWebKitUnloadFetchRefusal(error, page, browserName)) errors.push(error)
        }
        observedPages.set(page, recordError)
        page.on('pageerror', recordError)
      }
      await use({ observePage })
      observedPages.forEach((recordError, page) => page.off('pageerror', recordError))
      if (errors.length > 0) {
        const details = errors
          .map((error, index) => `${index + 1}. ${error.stack ?? error.message}`)
          .join('\n\n')
        throw new Error(
          `Uncaught browser exception${errors.length === 1 ? '' : 's'}:\n\n${details}`
        )
      }
    },
    { auto: true },
  ],
  pageCoverageCollector: [
    async ({ browserName }, use, testInfo) => {
      const collector = createPageCoverageCollector(browserName, testInfo.workerIndex)
      try {
        await use(collector)
      } finally {
        await collector.flush()
      }
    },
    { auto: true },
  ],
  page: async ({ page, pageCoverageCollector }, use) => {
    await pageCoverageCollector.trackPage(page)
    try {
      await use(page)
    } finally {
      await pageCoverageCollector.collectPage(page)
    }
  },
  context: async ({ context, pageErrorObserver, pageCoverageCollector }, use) => {
    const observePage = (page: Page) => {
      pageErrorObserver.observePage(page)
      void pageCoverageCollector.trackPage(page)
    }
    await exposePlanningMutationBodies(context)
    context.pages().forEach(observePage)
    context.on('page', observePage)
    try {
      await use(context)
    } finally {
      context.off('page', observePage)
      await pageCoverageCollector.collectContext(context)
    }
  },
  newObservedContext: async (
    { browser, pageErrorObserver, pageCoverageCollector, baseURL, extraHTTPHeaders },
    use
  ) => {
    const observePage = (page: Page) => {
      pageErrorObserver.observePage(page)
      void pageCoverageCollector.trackPage(page)
    }
    const contexts: BrowserContext[] = []
    try {
      await use(async (options) => {
        // `browser.newContext` does not inherit fixture options such as `baseURL` or `extraHTTPHeaders`.
        const resolvedBaseURL = options?.baseURL ?? baseURL
        const context = await browser.newContext({
          ...options,
          ...(resolvedBaseURL !== undefined ? { baseURL: resolvedBaseURL } : {}),
          extraHTTPHeaders: { ...extraHTTPHeaders, ...options?.extraHTTPHeaders },
        })
        await exposePlanningMutationBodies(context)
        context.pages().forEach(observePage)
        context.on('page', observePage)
        contexts.push(context)
        return context
      })
    } finally {
      // Close whatever the spec left open so no secondary context outlives its test.
      await Promise.all(
        contexts.map(async (context) => {
          context.off('page', observePage)
          await pageCoverageCollector.collectContext(context)
          await context.close()
        })
      )
    }
  },
})
