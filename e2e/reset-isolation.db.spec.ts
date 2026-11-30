import { test, expect } from './dbFixtures'
import { requireStateRows, serverState } from './serverTestState'

const LEAK_PREFIX = 'Leaked write'

// The second test must follow the first on the same worker, against the same server.
test.describe.configure({ mode: 'serial' })

test.describe('per-test reset', () => {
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

  test('the next test starts from the seed, with no browser context left from the last', async ({
    browser,
    context,
    request,
  }) => {
    expect(browser.contexts()).toHaveLength(1)
    expect(browser.contexts()[0]).toBe(context)
    // Long enough for a write loop that survived the teardown to commit again.
    await new Promise((resolve) => setTimeout(resolve, 1_000))
    const clients = requireStateRows(await serverState(request), 'clients')
    expect(clients.filter((client) => client.name?.startsWith(LEAK_PREFIX))).toEqual([])
  })
})
