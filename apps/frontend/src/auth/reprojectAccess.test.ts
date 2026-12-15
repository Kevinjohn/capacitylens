import { beforeEach, describe, expect, it, vi } from 'vitest'

const { invalidateMemberships, refreshCompanySummaries, refreshPlanning, state } = vi.hoisted(
  () => {
    const storeState = {
      activeCompanyId: 'a-studio',
    }
    return {
      invalidateMemberships: vi.fn(),
      refreshCompanySummaries: vi.fn(),
      refreshPlanning: vi.fn(),
      state: storeState,
    }
  }
)

vi.mock('@/store/useStore', () => ({
  useStore: {
    getState: () => ({ invalidateMemberships, refreshPlanning, ...state }),
  },
}))
vi.mock('./useCompanySummaries', () => ({ refreshCompanySummaries }))

import { reprojectAccess } from './reprojectAccess'

describe('reprojectAccess', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    refreshCompanySummaries.mockResolvedValue([])
    refreshPlanning.mockResolvedValue(true)
  })

  it('invalidates actor-dependent membership data before reloading the active company', async () => {
    await expect(reprojectAccess('a-studio')).resolves.toBe(true)
    expect(invalidateMemberships).toHaveBeenCalledOnce()
    expect(refreshCompanySummaries).toHaveBeenCalledWith({
      preserveActiveCompanyIfMissing: true,
    })
    expect(refreshPlanning).toHaveBeenCalledExactlyOnceWith({ fresh: true })
  })

  it('joins an in-flight planning read when fresh is false', async () => {
    await expect(
      reprojectAccess('a-studio', { includeCompanySummaries: false, fresh: false })
    ).resolves.toBe(true)
    expect(refreshCompanySummaries).not.toHaveBeenCalled()
    expect(refreshPlanning).toHaveBeenCalledExactlyOnceWith(undefined)
  })

  it('stops when authoritative company summaries cannot be loaded', async () => {
    refreshCompanySummaries.mockResolvedValue(null)

    await expect(reprojectAccess('a-studio')).resolves.toBe(false)
    expect(refreshPlanning).not.toHaveBeenCalled()
  })

  it('reports a company-set reload failure', async () => {
    refreshPlanning.mockResolvedValue(false)

    await expect(reprojectAccess('a-studio')).resolves.toBe(false)
  })
})
