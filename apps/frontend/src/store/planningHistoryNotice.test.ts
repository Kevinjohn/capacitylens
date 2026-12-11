import { afterEach, describe, expect, it } from 'vitest'
import { PlanningCacheError } from '@/data/planning/planningErrors'
import { runHistoryStepWithNotice } from './planningHistoryNotice'
import { useStore } from './useStore'

afterEach(() => useStore.getState().setNotice(null))

describe('Undo and Redo notices', () => {
  it('tells the person to refresh when an out-of-date View as member context refuses the step', async () => {
    const message =
      'This page is out of date because View as member started or ended. Refresh the page and try again.'
    runHistoryStepWithNotice('undo', () =>
      Promise.reject(new PlanningCacheError(message, 'E_MASQUERADE_CONTEXT_CHANGED', 409))
    )
    await expect.poll(() => useStore.getState().notice).toEqual({ message, tone: 'error' })
  })

  it('adds no notice for a stale revision, which the refreshed schedule shows', async () => {
    runHistoryStepWithNotice('redo', () =>
      Promise.reject(new PlanningCacheError('Changed.', 'E_STALE_REVISION', 409))
    )
    // The rejection handler runs within one macrotask.
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(useStore.getState().notice).toBeNull()
  })
})
