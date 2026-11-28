import type { Page, Request, Route } from '@playwright/test'

/** Exposes the intercepted-request count and releases matching requests back to the network. */
export interface RequestFailureGate {
  attempts: () => number
  release: () => void
}

/** Return the selected browser requests (matching `url` and `matches`) as failures until the test releases the gate.
 * The rest of the browser, API and database remain real so resilience specs exercise
 * the production recovery path rather than replacing the application with mocks. */
export async function failRequestsUntilReleased(
  page: Page,
  url: string | RegExp,
  response: { status: number; body: Record<string, unknown> },
  matches: (request: Request) => boolean = () => true
): Promise<RequestFailureGate> {
  let released = false
  let attempts = 0

  await page.route(url, async (route) => {
    if (released || !matches(route.request())) {
      await route.fallback()
      return
    }

    attempts += 1
    await route.fulfill({
      status: response.status,
      contentType: 'application/json',
      body: JSON.stringify(response.body),
    })
  })

  return {
    attempts: () => attempts,
    release: () => {
      released = true
    },
  }
}

/** Exposes the held-request count and settles every held request at once. */
export interface RequestHoldGate {
  held: () => number
  /** Sends the held requests on to the real server, or answers them with `failure` instead. */
  release: (failure?: { status: number; body: Record<string, unknown> }) => Promise<void>
}

/** Hold the selected browser requests (matching `url` and `matches`) in flight until the test
 * releases them, so a spec can look at the page while a write is unanswered. Later matching
 * requests pass through once the gate is released. */
export async function holdRequestsUntilReleased(
  page: Page,
  url: string | RegExp,
  matches: (request: Request) => boolean = () => true
): Promise<RequestHoldGate> {
  let released = false
  const held: Route[] = []

  await page.route(url, async (route) => {
    if (released || !matches(route.request())) {
      await route.fallback()
      return
    }
    held.push(route)
  })

  return {
    held: () => held.length,
    release: async (failure) => {
      released = true
      for (const route of held.splice(0)) {
        await (failure
          ? route.fulfill({
              status: failure.status,
              contentType: 'application/json',
              body: JSON.stringify(failure.body),
            })
          : route.fallback())
      }
    },
  }
}
