import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeCompany, makeAppData, resetStoreWithCompany } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { state, inactiveStatus, createHarness } from '@/test/masqueradeModelTestKit'
import { createDeferred } from '@/test/createDeferred'

beforeEach(async () => {
  await resetStoreWithCompany()
  useStore.getState().setMasquerade({ kind: 'inactive' })
  useStore.getState().setNotice(null)
})

describe('MasqueradeModel', () => {
  it('discards a cold failed projection when validated server status says the masquerade ended', async () => {
    useStore.getState().clearPlanning()
    const { model } = createHarness({ readBootstrapCompany: vi.fn(async () => null) })
    await model.adoptStatus({ active: true, ...state })
    expect(useStore.getState().masquerade.kind).toBe('starting')
    await model.adoptStatus(inactiveStatus)
    expect(useStore.getState().masquerade.kind).toBe('inactive')
    expect(useStore.getState().activeCompanyId).toBeNull()
  })

  it('loads a cold validated masquerade from canonical company data before selecting it', async () => {
    useStore.getState().clearPlanning()
    const read = createDeferred<string | null>()
    const { model, dependencies } = createHarness({
      readBootstrapCompany: vi.fn(() => read.promise),
      reproject: vi.fn(async () => {
        useStore.setState({
          data: makeAppData({
            companies: [makeCompany({ id: 'a-studio', name: 'Wayne Enterprises' })],
          }),
        })
        return true
      }),
    })
    const adoption = model.adoptStatus({ active: true, ...state })
    expect(useStore.getState().activeCompanyId).toBeNull()
    expect(useStore.getState().masquerade.kind).toBe('starting')
    read.resolve('Wayne Enterprises')
    await adoption
    expect(dependencies.readBootstrapCompany).toHaveBeenCalledExactlyOnceWith('a-studio')
    expect(dependencies.reproject).toHaveBeenCalledExactlyOnceWith('a-studio', {
      includeCompanySummaries: false,
      fresh: false,
    })
    expect(useStore.getState().activeCompanyId).toBe('a-studio')
    expect(useStore.getState().masquerade.kind).toBe('active')
  })

  it('uses companyName from masquerade status without calling readBootstrapCompany', async () => {
    useStore.getState().clearPlanning()
    const { model, dependencies } = createHarness({
      reproject: vi.fn(async () => {
        useStore.setState({
          data: makeAppData({
            companies: [makeCompany({ id: 'a-studio', name: 'Wayne Enterprises' })],
          }),
        })
        return true
      }),
    })

    await model.adoptStatus({ active: true, ...state, companyName: 'Wayne Enterprises' })

    expect(dependencies.readBootstrapCompany).not.toHaveBeenCalled()
    expect(dependencies.reproject).toHaveBeenCalledExactlyOnceWith('a-studio', {
      includeCompanySummaries: false,
      fresh: false,
    })
    expect(useStore.getState().activeCompanyId).toBe('a-studio')
    expect(useStore.getState().companySummaries).toEqual([
      { id: 'a-studio', name: 'Wayne Enterprises', role: 'viewer' },
    ])
    expect(useStore.getState().masquerade.kind).toBe('active')
  })

  it('keeps a failed cold read gated and lets retry load the canonical company', async () => {
    useStore.getState().clearPlanning()
    const { model, dependencies } = createHarness({
      readBootstrapCompany: vi
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce('Wayne Enterprises'),
    })
    await model.adoptStatus({ active: true, ...state })
    expect(useStore.getState().masquerade.kind).toBe('starting')
    expect(useStore.getState().activeCompanyId).toBeNull()
    await expect(model.retryProjection()).resolves.toBe(true)
    expect(dependencies.readBootstrapCompany).toHaveBeenCalledTimes(2)
    expect(useStore.getState().masquerade.kind).toBe('active')
  })

  it('keeps the cold recovery path when ending a selected projection is retried', async () => {
    useStore.getState().clearPlanning()
    const { model, dependencies } = createHarness({
      reproject: vi.fn(async () => false),
      switchCompany: vi
        .fn()
        .mockResolvedValueOnce({ kind: 'failed' })
        .mockResolvedValueOnce({ kind: 'reloaded' }),
    })
    await model.adoptStatus({ active: true, ...state })
    expect(useStore.getState().activeCompanyId).toBe(state.companyId)
    expect(useStore.getState().masquerade.kind).toBe('starting')
    await expect(model.end()).resolves.toBe(false)
    expect(useStore.getState().masquerade.kind).toBe('ending')

    await expect(model.end()).resolves.toBe(true)

    expect(dependencies.switchCompany).toHaveBeenNthCalledWith(2, null)
    expect(dependencies.reproject).toHaveBeenCalledExactlyOnceWith(state.companyId, {
      includeCompanySummaries: false,
      fresh: false,
    })
    expect(useStore.getState().masquerade.kind).toBe('inactive')
  })

  it('leaves the ending transition in charge of the current proof', async () => {
    const ending = createDeferred<void>()
    const setMasqueradeToken = vi.fn()
    const { model, dependencies } = createHarness({ setMasqueradeToken })
    vi.mocked(dependencies.api.end).mockReturnValueOnce(ending.promise)
    await model.start(state.companyId, state.targetUserId)
    const result = model.end()
    expect(useStore.getState().masquerade.kind).toBe('ending')
    setMasqueradeToken.mockClear()

    try {
      await model.adoptStatus(inactiveStatus)
      expect(setMasqueradeToken).not.toHaveBeenCalled()
    } finally {
      ending.resolve(undefined)
      await result
    }
    expect(setMasqueradeToken).toHaveBeenCalledExactlyOnceWith(inactiveStatus.masqueradeToken)
  })

  it('invalidates a deferred cold read on auth loss without republishing private state', async () => {
    useStore.getState().clearPlanning()
    const read = createDeferred<string | null>()
    const { model } = createHarness({ readBootstrapCompany: vi.fn(() => read.promise) })
    const adoption = model.adoptStatus({ active: true, ...state })
    model.invalidate()
    read.resolve('Wayne Enterprises')
    await adoption
    expect(useStore.getState().activeCompanyId).toBeNull()
    expect(useStore.getState().companySummaries).toEqual([])
    expect(useStore.getState().masquerade.kind).toBe('inactive')
  })
})
