import { beforeEach, describe, expect, it, vi } from 'vitest'

const { invalidateMemberships, refreshCompanySummaries, refreshPlanning, setState, state } =
  vi.hoisted(() => {
    const storeState = {
      activeCompanyId: 'a-studio',
      membershipRevision: 0,
      companySummariesRequestId: 1,
      companySummariesBootstrap: null as null | {
        userId: string
        requestId: number
        membershipRevision: number
        publishedAt: number
      },
    }
    return {
      invalidateMemberships: vi.fn(() => {
        storeState.membershipRevision += 1
      }),
      refreshCompanySummaries: vi.fn(),
      refreshPlanning: vi.fn(),
      setState: vi.fn((partial: Partial<typeof storeState>) => {
        Object.assign(storeState, partial)
      }),
      state: storeState,
    }
  })

vi.mock('@/store/useStore', () => ({
  useStore: {
    getState: () => ({ invalidateMemberships, refreshPlanning, ...state }),
    setState,
  },
}))
vi.mock('./useCompanySummaries', () => ({ refreshCompanySummaries }))

import { reprojectAccess } from './reprojectAccess'

describe('reprojectAccess', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.membershipRevision = 0
    state.companySummariesRequestId = 1
    state.companySummariesBootstrap = null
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

  it('skips company summaries and carries forward a fresh bootstrap handoff when omitted', async () => {
    state.companySummariesBootstrap = {
      userId: 'u1',
      requestId: 1,
      membershipRevision: 0,
      publishedAt: Date.now(),
    }

    await expect(reprojectAccess('a-studio', { includeCompanySummaries: false })).resolves.toBe(
      true
    )
    expect(invalidateMemberships).toHaveBeenCalledOnce()
    expect(refreshCompanySummaries).not.toHaveBeenCalled()
    expect(state.companySummariesBootstrap.membershipRevision).toBe(1)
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
