import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MasqueradeState, MasqueradeStatus } from './masqueradeApi'
import { resetStoreWithCompany } from '@/test/fixtures'
import { useStore } from '@/store/useStore'
import { state, inactiveStatus, createHarness } from '@/test/masqueradeModelTestKit'
import { createDeferred } from '@/test/createDeferred'
import { getMasqueradeToken, setMasqueradeToken } from '@/api/masqueradeToken'

beforeEach(async () => {
  await resetStoreWithCompany()
  useStore.getState().setMasquerade({ kind: 'inactive' })
  useStore.getState().setNotice(null)
})

describe('MasqueradeModel', () => {
  it('invalidates a captured reconciliation when its company or identity changes', async () => {
    await resetStoreWithCompany('a-studio')
    const { model } = createHarness({
      switchCompany: vi.fn(async (companyId: string | null) => {
        useStore.getState().setActiveCompany(companyId)
        return { kind: 'reloaded' as const }
      }),
    })
    const beforeCompanySwitch = model.captureStatusReconciliation()

    await expect(model.transitionCompany('a-loft')).resolves.toBe(true)
    expect(beforeCompanySwitch()).toBe(false)

    const beforeIdentityChange = model.captureStatusReconciliation()
    model.invalidate()
    expect(beforeIdentityChange()).toBe(false)
  })

  it('holds a newly adopted status behind a blocked old-actor read until a fresh retry finishes', async () => {
    await resetStoreWithCompany('a-studio')
    const oldRead = createDeferred<void>()
    const freshRead = createDeferred<boolean>()
    const otherRelease = useStore.getState().suspendPlanningIntents()
    expect(otherRelease).toBeTypeOf('function')
    useStore.setState((current) => ({
      planning: { ...current.planning, phase: { kind: 'loading', lastWrite: null } },
    }))
    const { model, dependencies } = createHarness({
      suspend: vi.fn(() => useStore.getState().suspendPlanningIntents()),
      reproject: vi.fn(() => freshRead.promise),
    })

    await model.adoptStatus({ active: true, ...state })
    expect(useStore.getState().masquerade.kind).toBe('starting')
    expect(dependencies.reproject).not.toHaveBeenCalled()
    expect(useStore.getState().notice).toMatchObject({ tone: 'error' })

    oldRead.resolve()
    await oldRead.promise
    otherRelease?.()
    useStore.setState((current) => ({
      planning: { ...current.planning, phase: { kind: 'ready', lastWrite: null } },
    }))
    const retry = model.retryProjection()
    expect(dependencies.reproject).toHaveBeenCalledExactlyOnceWith('a-studio', {
      includeCompanySummaries: false,
    })
    expect(useStore.getState().masquerade.kind).toBe('starting')
    freshRead.resolve(true)
    await expect(retry).resolves.toBe(true)
    expect(useStore.getState().masquerade.kind).toBe('active')
  })

  it('lets a newer server status supersede a pending local start without publishing its late response', async () => {
    await resetStoreWithCompany('a-studio')
    const oldStart = createDeferred<MasqueradeState>()
    const newer = {
      ...state,
      token: 'token-2',
      masqueradeToken: 'token-2',
      targetUserId: 'u-editor',
      targetName: 'Dick Grayson',
    }
    const { model, dependencies } = createHarness({
      api: {
        status: vi.fn(async () => ({ active: true, ...newer })),
        start: vi.fn(() => oldStart.promise),
        end: vi.fn(async () => {}),
      },
    })

    const starting = model.start(state.companyId, state.targetUserId)
    await vi.waitFor(() => expect(dependencies.api.start).toHaveBeenCalledOnce())
    await model.adoptStatus({ active: true, ...newer })
    expect(useStore.getState().masquerade).toMatchObject({ kind: 'active', state: newer })
    oldStart.resolve(state)
    await expect(starting).resolves.toBe(false)
    expect(useStore.getState().masquerade).toMatchObject({ kind: 'active', state: newer })
  })

  it('reconciles the idle proof after a context refusal releases the pending start', async () => {
    const focus = createDeferred<MasqueradeStatus>()
    const refusal = createDeferred<MasqueradeState>()
    const recovery = createDeferred<MasqueradeStatus>()
    const status = vi
      .fn<() => Promise<MasqueradeStatus>>()
      .mockReturnValueOnce(focus.promise)
      .mockReturnValueOnce(recovery.promise)
    const start = vi
      .fn<() => Promise<MasqueradeState>>()
      .mockReturnValueOnce(refusal.promise)
      .mockImplementationOnce(async () => {
        expect(getMasqueradeToken()).toBe(inactiveStatus.masqueradeToken)
        return state
      })
    const { model, resume } = createHarness({ api: { status, start, end: vi.fn(async () => {}) } })
    setMasqueradeToken('old-idle-proof')
    const attempt = model.start(state.companyId, state.targetUserId)
    try {
      const fromFocus = status().then((result) => model.adoptStatus(result))
      focus.resolve(inactiveStatus)
      await fromFocus
      expect(getMasqueradeToken()).toBe('old-idle-proof')

      // The fetch layer signals the context refusal before the start promise rejects.
      model.restoreServerEndedProjection()
      expect(status).toHaveBeenCalledOnce()
      refusal.reject(new Error('View as member context changed.'))
      await vi.waitFor(() => expect(status).toHaveBeenCalledTimes(2))
      expect(resume).toHaveBeenCalledOnce()
      expect(useStore.getState().masquerade.kind).toBe('inactive')
      recovery.resolve(inactiveStatus)
      await expect(attempt).resolves.toBe(false)
      expect(getMasqueradeToken()).toBe(inactiveStatus.masqueradeToken)
      expect(useStore.getState().notice).toEqual({
        message: 'View as member context changed.',
        tone: 'error',
      })
      await expect(model.start(state.companyId, state.targetUserId)).resolves.toBe(true)
    } finally {
      refusal.resolve(state)
      recovery.resolve(inactiveStatus)
      await attempt
      model.invalidate()
    }
  })

  it('reconciles an idle-context failure when another tab starts masquerade', async () => {
    await resetStoreWithCompany('a-studio')
    const remote = {
      ...state,
      token: 'remote-mode-token',
      masqueradeToken: 'remote-mode-token',
      targetUserId: 'u-editor',
      targetName: 'Dick Grayson',
    }
    const { model, dependencies } = createHarness({
      api: {
        status: vi.fn(async (): Promise<MasqueradeStatus> => ({ active: true, ...remote })),
        start: vi.fn(async () => state),
        end: vi.fn(async () => {}),
      },
    })

    model.restoreServerEndedProjection()

    await vi.waitFor(() =>
      expect(useStore.getState().masquerade).toMatchObject({ kind: 'active', state: remote })
    )
    expect(dependencies.api.status).toHaveBeenCalledOnce()
    expect(dependencies.reproject).toHaveBeenCalledWith(state.companyId, {
      includeCompanySummaries: false,
    })
    expect(useStore.getState().masquerade).toMatchObject({ kind: 'active', state: remote })
  })
})

describe('MasqueradeModel shared-session reconciliation', () => {
  it('restores the real projection when another tab has ended the shared session masquerade', async () => {
    const { model, dependencies, resume } = createHarness()
    await model.adoptStatus({ active: true, ...state })

    await model.adoptStatus(inactiveStatus)
    await vi.waitFor(() => expect(useStore.getState().masquerade.kind).toBe('inactive'))

    expect(dependencies.reproject).toHaveBeenCalledWith(state.companyId)
    expect(resume).toHaveBeenCalledWith()
  })

  it('keeps the real projection suspended until its reload succeeds', async () => {
    const { model, resume } = createHarness({ reproject: vi.fn(async () => false) })
    await model.adoptStatus({ active: true, ...state })

    model.restoreServerEndedProjection()
    await vi.waitFor(() =>
      expect(useStore.getState().notice?.message).toContain('could not be restored')
    )

    expect(useStore.getState().masquerade.kind).toBe('ending')
    expect(resume).not.toHaveBeenCalled()
  })
})
