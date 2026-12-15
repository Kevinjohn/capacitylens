import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getMasqueradeToken, setMasqueradeToken } from '@/api/masqueradeToken'
import { useStore } from '@/store/useStore'
import { createHarness, inactiveStatus, state } from '@/test/masqueradeModelTestKit'

beforeEach(() => {
  setMasqueradeToken(null)
  useStore.setState({
    activeCompanyId: 'a-studio',
    companySummaries: [],
    companySummariesComplete: false,
    masquerade: { kind: 'inactive' },
    notice: null,
  })
})

describe('MasqueradeModel', () => {
  it('starts masquerade and performs a full page reload to /', async () => {
    const { model, dependencies } = createHarness()

    await expect(model.start('a-studio', 'u-viewer')).resolves.toBe(true)

    expect(dependencies.api.start).toHaveBeenCalledWith('a-studio', 'u-viewer')
    expect(getMasqueradeToken()).toBe(state.token)
    expect(dependencies.reloadTo).toHaveBeenCalledExactlyOnceWith('/')
  })

  it('refuses starting a second masquerade while one is active', async () => {
    const { model, dependencies } = createHarness()
    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })

    await expect(model.start('a-studio', 'u-other')).resolves.toBe(false)

    expect(dependencies.api.start).not.toHaveBeenCalled()
    expect(dependencies.reloadTo).not.toHaveBeenCalled()
    expect(useStore.getState().notice).toEqual({
      message: 'End the current View as member before starting another.',
      tone: 'error',
    })
  })

  it('reports start failures without reloading', async () => {
    const { model, dependencies } = createHarness()
    vi.mocked(dependencies.api.start).mockRejectedValueOnce(new Error('Target user is inactive.'))

    await expect(model.start('a-studio', 'u-viewer')).resolves.toBe(false)

    expect(dependencies.reloadTo).not.toHaveBeenCalled()
    expect(useStore.getState().notice).toEqual({
      message: 'Target user is inactive.',
      tone: 'error',
    })
  })

  it('ends masquerade, clears token and state, and reloads to /', async () => {
    const { model, dependencies } = createHarness()
    setMasqueradeToken(state.token)
    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })

    await expect(model.end('explicit')).resolves.toBe(true)

    expect(dependencies.api.end).toHaveBeenCalledWith(state.token, 'explicit')
    expect(getMasqueradeToken()).toBeNull()
    expect(useStore.getState().masquerade).toEqual({ kind: 'inactive' })
    expect(dependencies.reloadTo).toHaveBeenCalledExactlyOnceWith('/')
  })

  it('keeps the active state and reports an error when end fails', async () => {
    const { model, dependencies } = createHarness()
    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })
    vi.mocked(dependencies.api.end).mockRejectedValueOnce(new Error('Network unavailable.'))

    await expect(model.end('explicit')).resolves.toBe(false)

    expect(dependencies.reloadTo).not.toHaveBeenCalled()
    expect(useStore.getState().masquerade.kind).toBe('active')
    expect(useStore.getState().notice).toEqual({
      message: 'Network unavailable.',
      tone: 'error',
    })
  })

  it('deduplicates reloads when server-ended recovery fires repeatedly', () => {
    const { model, dependencies } = createHarness()
    setMasqueradeToken(state.token)
    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })

    model.restoreServerEndedProjection()
    model.restoreServerEndedProjection()

    expect(getMasqueradeToken()).toBeNull()
    expect(useStore.getState().masquerade).toEqual({ kind: 'inactive' })
    expect(dependencies.reloadTo).toHaveBeenCalledExactlyOnceWith('/')
  })

  it('adopts a cold active bootstrap status and seeds company summaries from companyName', async () => {
    useStore.setState({ activeCompanyId: null })
    const { model, dependencies } = createHarness()

    await model.adoptStatus({
      ...state,
      active: true,
      companyName: 'Wayne Enterprises',
      masqueradeToken: state.token,
    })

    expect(dependencies.readBootstrapCompany).not.toHaveBeenCalled()
    expect(dependencies.reloadTo).not.toHaveBeenCalled()
    expect(getMasqueradeToken()).toBe(state.token)
    expect(useStore.getState().activeCompanyId).toBe('a-studio')
    expect(useStore.getState().companySummaries).toEqual([
      { id: 'a-studio', name: 'Wayne Enterprises', role: 'viewer' },
    ])
    expect(useStore.getState().masquerade.kind).toBe('active')
  })

  it('reloads when an active local masquerade observes an inactive server status', async () => {
    const { model, dependencies } = createHarness()
    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })

    await model.adoptStatus(inactiveStatus)

    expect(useStore.getState().masquerade).toEqual({ kind: 'inactive' })
    expect(dependencies.reloadTo).toHaveBeenCalledExactlyOnceWith('/')
  })

  it('switches companies only when masquerade is inactive', async () => {
    const { model, dependencies } = createHarness()

    await expect(model.transitionCompany('a-loft')).resolves.toBe(true)
    expect(dependencies.switchCompany).toHaveBeenCalledWith('a-loft')

    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })
    await expect(model.transitionCompany('a-other')).resolves.toBe(false)
    expect(dependencies.switchCompany).toHaveBeenCalledTimes(1)
  })
})
