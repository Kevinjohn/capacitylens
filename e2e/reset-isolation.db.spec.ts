import { test, expect } from './dbFixtures'
import { TEST_TOKEN_HEADER } from './drainProxy'
import { requireStateRows, serverState } from './serverTestState'

const LEAK_PREFIX = 'Leaked write'
const HELD_CLIENT = 'Held write'
// Longer than a test's teardown and the next test's setup take, so the write is still on its way to
// the server when the next test's reset starts.
const HOLD_MS = 1_500

// Each test must follow the previous one on the same worker, against the same server.
test.describe.configure({ mode: 'serial' })

/** The server's answer to the held write of the second test, read by the third. */
let heldAnswer: Promise<number> | undefined
/** The second test's token, which the third sends after its own reset. */
let previousToken: string | undefined

// Engine-sensitive: each engine applies context headers, and so the test token, its own way.
test.describe('per-test reset', { tag: '@engine' }, () => {
  test('a test may end while its page is still writing', async ({ page, request }) => {
    await page.goto('/health/ready')
    // Creates clients through the real API, one after another, until the page's context closes.
    // The loop runs on in the page after this call returns; a failed write is a page error.
    await page.evaluate((prefix) => {
      const json = async (response: Response) => {
        if (!response.ok) throw new Error(`${response.url} answered ${response.status}`)
        return (await response.json()) as { data: Record<string, unknown> }
      }
      const write = async () => {
        const { data: mode } = await json(await fetch('/api/v1/masquerade?companyId=a-studio'))
        for (let index = 0; ; index += 1) {
          const { data: planning } = await json(await fetch('/api/v1/companies/a-studio/planning'))
          await json(
            await fetch('/api/v1/companies/a-studio/planning/mutations', {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                'X-Masquerade-Context': String(mode.masqueradeToken),
              },
              body: JSON.stringify({
                mutationId: crypto.randomUUID(),
                baseRevision: planning.revision,
                intent: {
                  operation: 'catalogue.create',
                  entity: {
                    entity: 'clients',
                    id: crypto.randomUUID(),
                    fields: { name: `${prefix} ${index}`, color: '#76a5e7' },
                  },
                },
              }),
            })
          )
        }
      }
      void write()
    }, LEAK_PREFIX)
    await expect
      .poll(async () =>
        requireStateRows(await serverState(request), 'clients').some((client) =>
          client.name?.startsWith(LEAK_PREFIX)
        )
      )
      .toBe(true)
  })

  test('a test may end while its last write has not reached the server yet', async ({
    page,
    dbServer,
    dbReset,
  }) => {
    previousToken = dbReset
    // The proxy keeps the write from the server until after this test's context has closed.
    const hold = dbServer.proxy.holdNext(
      (method, path) => method === 'POST' && path.endsWith('/planning/mutations'),
      HOLD_MS
    )
    heldAnswer = hold.answered
    await page.goto('/health/ready')
    await page.evaluate(async (name) => {
      const read = async (path: string) =>
        ((await (await fetch(path)).json()) as { data: Record<string, unknown> }).data
      const mode = await read('/api/v1/masquerade?companyId=a-studio')
      const planning = await read('/api/v1/companies/a-studio/planning')
      // Not awaited: the page closes while the write is held. Its browser-side failure is expected.
      void fetch('/api/v1/companies/a-studio/planning/mutations', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'X-Masquerade-Context': String(mode.masqueradeToken),
        },
        body: JSON.stringify({
          mutationId: crypto.randomUUID(),
          baseRevision: planning.revision,
          intent: {
            operation: 'catalogue.create',
            entity: {
              entity: 'clients',
              id: crypto.randomUUID(),
              fields: { name, color: '#76a5e7' },
            },
          },
        }),
      }).catch((error: unknown) => console.info('The held write ended with its page:', error))
    }, HELD_CLIENT)
    await hold.held
  })

  test('the next test starts from the seed, with no browser context left from the last', async ({
    browser,
    context,
    request,
  }) => {
    expect(browser.contexts()).toHaveLength(1)
    expect(browser.contexts()[0]).toBe(context)
    // The held write reached the server and committed; the reset still removed it.
    expect(await heldAnswer).toBe(200)
    // A request the last test sends from now on is refused before it reaches the server.
    if (!previousToken) throw new Error('The second test did not record its token.')
    const late = await request.get('/api/v1/companies/a-studio/planning', {
      headers: { [TEST_TOKEN_HEADER]: previousToken },
    })
    expect(late.status()).toBe(409)
    // Long enough for a write loop that survived the teardown to commit again.
    await new Promise((resolve) => setTimeout(resolve, 1_000))
    const clients = requireStateRows(await serverState(request), 'clients')
    expect(
      clients.filter(
        (client) => client.name?.startsWith(LEAK_PREFIX) || client.name === HELD_CLIENT
      )
    ).toEqual([])
  })
})
