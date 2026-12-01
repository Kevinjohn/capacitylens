import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MasqueradeState, MasqueradeStatus } from './masqueradeApi'
import { loadPlanningData, makeCompany, makeAppData, resetStoreWithCompany } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { state, inactiveStatus, createHarness } from '@/test/masqueradeModelTestKit'

beforeEach(async () => {
  await resetStoreWithCompany()
  useStore.getState().setMasquerade({ kind: 'inactive' })
  useStore.getState().setNotice(null)
})

describe('MasqueradeModel', () => {
  it('does not dispatch a start while another replacement owns the planning lock', async () => {
    const { model, dependencies } = createHarness({ suspend: vi.fn(() => null) })
    await expect(model.start(state.companyId, state.targetUserId)).resolves.toBe(false)
    expect(dependencies.api.start).not.toHaveBeenCalled()
    expect(useStore.getState().masquerade.kind).toBe('inactive')
  })

  it('acquires one suspension across start and end, then releases it once after the real reload', async () => {
    const { model, dependencies, resume } = createHarness()
    const navigate = vi.fn(() => {
      expect(useStore.getState().masquerade).toEqual({ kind: 'inactive' })
    })

    await expect(model.start(state.companyId, state.targetUserId)).resolves.toBe(true)
    expect(useStore.getState().masquerade.kind).toBe('active')
    expect(dependencies.suspend).toHaveBeenCalledTimes(1)

    await expect(model.end('explicit', navigate)).resolves.toBe(true)
    expect(dependencies.suspend).toHaveBeenCalledTimes(1)
    expect(resume).toHaveBeenCalledOnce()
    expect(resume).toHaveBeenCalledWith()
    expect(useStore.getState().masquerade).toEqual({ kind: 'inactive' })
    expect(navigate).toHaveBeenCalledWith('/')
  })

  it('publishes the company name from the loaded company projection, not the member name', async () => {
    loadPlanningData(
      makeAppData({ companies: [makeCompany({ id: 'a-studio', name: 'Wayne Enterprises' })] })
    )
    useStore.getState().setActiveCompany('a-studio')
    await useStore.getState().refreshPlanning()
    const { model } = createHarness()

    await expect(model.start(state.companyId, state.targetUserId)).resolves.toBe(true)

    expect(useStore.getState().companySummaries).toEqual([
      { id: 'a-studio', name: 'Wayne Enterprises', role: 'viewer' },
    ])
  })

  it('does not publish a cached company or target name before the projection is loaded', async () => {
    useStore.getState().setCompanySummaries({
      list: [{ id: 'old-company', name: 'Stark Industries', role: 'owner' }],
    })
    const { model } = createHarness()

    await model.adoptStatus({ active: true, ...state })

    expect(useStore.getState().companySummaries).toEqual([])
    expect(useStore.getState().companySummariesComplete).toBe(false)
  })

  it('aborts before suspension while planning is not ready for replacement', async () => {
    const { model, dependencies } = createHarness({
      readState: () => ({ ...useStore.getState(), planningReadyForReplacement: () => false }),
    })
    await expect(model.start(state.companyId, state.targetUserId)).resolves.toBe(false)
    expect(dependencies.suspend).not.toHaveBeenCalled()
    expect(dependencies.api.start).not.toHaveBeenCalled()
  })

  it('releases the suspension when the start request fails', async () => {
    const { model, resume } = createHarness({
      api: {
        status: vi.fn(async (): Promise<MasqueradeStatus> => inactiveStatus),
        start: vi.fn(async () => {
          throw new Error('denied')
        }),
        end: vi.fn(async () => {}),
      },
    })
    await expect(model.start(state.companyId, state.targetUserId)).resolves.toBe(false)
    expect(resume).toHaveBeenCalledWith()
    expect(useStore.getState().masquerade).toEqual({ kind: 'inactive' })
  })

  it('navigates to the schedule once the member projection is active', async () => {
    const { model } = createHarness()
    const navigate = vi.fn(() => {
      expect(useStore.getState().masquerade.kind).toBe('active')
    })
    await expect(model.start(state.companyId, state.targetUserId, navigate)).resolves.toBe(true)
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/')
  })

  it('does not navigate when the start is refused, fails or cannot load the projection', async () => {
    const navigate = vi.fn()
    const busy = createHarness({ suspend: vi.fn(() => null) })
    await expect(busy.model.start(state.companyId, state.targetUserId, navigate)).resolves.toBe(
      false
    )
    const refused = createHarness({
      api: {
        status: vi.fn(async (): Promise<MasqueradeStatus> => inactiveStatus),
        start: vi.fn(async () => {
          throw new Error('denied')
        }),
        end: vi.fn(async () => {}),
      },
    })
    await expect(refused.model.start(state.companyId, state.targetUserId, navigate)).resolves.toBe(
      false
    )
    const unprojected = createHarness({ reproject: vi.fn(async () => false) })
    await expect(
      unprojected.model.start(state.companyId, state.targetUserId, navigate)
    ).resolves.toBe(false)
    expect(navigate).not.toHaveBeenCalled()
  })

  it('stays suspended and starting when projection fails after a successful start', async () => {
    const { model, resume } = createHarness({ reproject: vi.fn(async () => false) })
    await expect(model.start(state.companyId, state.targetUserId)).resolves.toBe(false)
    expect(useStore.getState().masquerade).toMatchObject({ kind: 'starting', state })
    expect(resume).not.toHaveBeenCalled()
  })
})

describe('MasqueradeModel transitions', () => {
  it('reports a company switch requested while the start request is still in flight', async () => {
    let resolveStart!: (value: MasqueradeState) => void
    const startResponse = new Promise<MasqueradeState>((resolve) => {
      resolveStart = resolve
    })
    const { model, dependencies } = createHarness({
      api: {
        status: vi.fn(async (): Promise<MasqueradeStatus> => inactiveStatus),
        start: vi.fn(() => startResponse),
        end: vi.fn(async () => {}),
      },
    })

    const starting = model.start(state.companyId, state.targetUserId)
    await vi.waitFor(() => expect(useStore.getState().masquerade.kind).toBe('starting'))

    await expect(model.transitionCompany('a-loft')).resolves.toBe(false)
    expect(useStore.getState().notice).toMatchObject({
      message: 'Wait for the current View as member change to finish.',
      tone: 'error',
    })
    expect(dependencies.api.end).not.toHaveBeenCalled()
    expect(dependencies.switchCompany).not.toHaveBeenCalled()

    resolveStart(state)
    await expect(starting).resolves.toBe(true)
  })

  it('keeps a failed projection retry contained and suspended', async () => {
    const { model, resume } = createHarness({
      reproject: vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('offline')),
    })
    await model.start(state.companyId, state.targetUserId)

    await expect(model.retryProjection()).resolves.toBe(false)
    expect(useStore.getState().masquerade.kind).toBe('starting')
    expect(resume).not.toHaveBeenCalled()
  })
})
