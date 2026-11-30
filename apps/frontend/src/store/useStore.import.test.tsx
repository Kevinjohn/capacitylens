import { render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

// The real transport, so a planning read would reach fetch.
vi.unmock('@/data/planning/planningTransport')

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function importFreshStore() {
  vi.resetModules()
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({}))
  vi.stubGlobal('fetch', fetcher)
  const timeouts = vi.spyOn(globalThis, 'setTimeout')
  const intervals = vi.spyOn(globalThis, 'setInterval')
  const { useStore } = await import('./useStore')
  const { PlanningRefreshLifecycle } = await import('./planningRefresh')
  return { useStore, PlanningRefreshLifecycle, fetcher, timeouts, intervals }
}

it('importing the store starts no timer, request or company-change read', async () => {
  const { useStore, fetcher, timeouts, intervals } = await importFreshStore()
  expect(timeouts).not.toHaveBeenCalled()
  expect(intervals).not.toHaveBeenCalled()

  useStore.setState({ activeCompanyId: 'acct-wayne' })
  // Give a read the same time the mounted-lifecycle test below needs to reach fetch.
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(fetcher).not.toHaveBeenCalled()
})

it('reads the entered company once the refresh lifecycle is mounted', async () => {
  const { useStore, PlanningRefreshLifecycle, fetcher } = await importFreshStore()
  const view = render(<PlanningRefreshLifecycle />)

  useStore.setState({ activeCompanyId: 'acct-wayne' })
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalled())
  view.unmount()
})
