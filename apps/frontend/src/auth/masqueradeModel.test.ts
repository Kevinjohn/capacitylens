import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getMasqueradeToken, setMasqueradeToken } from '@/api/masqueradeToken'
import { useStore } from '@/store/useStore'
import { createHarness, inactiveStatus, state } from '@/test/masqueradeModelTestKit'

beforeEach(() => {
  window.sessionStorage.clear()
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
    expect(model.isReloading()).toBe(true)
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

  it('deduplicates concurrent start requests and aborts reload if invalidated mid-flight', async () => {
    let resolveStart!: (value: typeof state) => void
    const { model, dependencies } = createHarness({
      api: {
        status: vi.fn(async () => inactiveStatus),
        start: vi.fn(
          () =>
            new Promise<typeof state>((resolve) => {
              resolveStart = resolve
            })
        ),
        end: vi.fn(async () => {}),
      },
    })

    const first = model.start('a-studio', 'u-viewer')
    const second = model.start('a-studio', 'u-viewer')
    await expect(second).resolves.toBe(false)
    expect(dependencies.api.start).toHaveBeenCalledTimes(1)

    model.invalidate()
    resolveStart(state)
    await expect(first).resolves.toBe(false)
    expect(dependencies.reloadTo).not.toHaveBeenCalled()
  })

  it('reports start failures without reloading when reconciled status is inactive', async () => {
    const { model, dependencies } = createHarness()
    vi.mocked(dependencies.api.start).mockRejectedValueOnce(new Error('Target user is inactive.'))

    await expect(model.start('a-studio', 'u-viewer')).resolves.toBe(false)

    expect(dependencies.api.status).toHaveBeenCalledWith('a-studio')
    expect(dependencies.reloadTo).not.toHaveBeenCalled()
    expect(useStore.getState().notice).toEqual({
      message: 'Target user is inactive.',
      tone: 'error',
    })
  })

  it('reloads when start transport fails but server status shows masquerade started', async () => {
    const { model, dependencies } = createHarness()
    vi.mocked(dependencies.api.start).mockRejectedValueOnce(new Error('Network dropped.'))
    vi.mocked(dependencies.api.status).mockResolvedValueOnce({
      ...state,
      active: true,
      masqueradeToken: state.token,
    })

    await expect(model.start('a-studio', 'u-viewer')).resolves.toBe(true)

    expect(getMasqueradeToken()).toBe(state.token)
    expect(dependencies.reloadTo).toHaveBeenCalledExactlyOnceWith('/')
  })

  it('ends masquerade, clears token, keeps read-only state until unload, and reloads to /', async () => {
    const { model, dependencies } = createHarness()
    setMasqueradeToken(state.token)
    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })

    await expect(model.end('explicit')).resolves.toBe(true)

    expect(dependencies.api.end).toHaveBeenCalledWith(state.token, 'explicit')
    expect(getMasqueradeToken()).toBeNull()
    expect(useStore.getState().masquerade.kind).toBe('active')
    expect(model.isReloading()).toBe(true)
    expect(dependencies.reloadTo).toHaveBeenCalledExactlyOnceWith('/')
  })

  it('keeps the active state and reports an error when end fails and server is still active', async () => {
    const { model, dependencies } = createHarness()
    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })
    vi.mocked(dependencies.api.end).mockRejectedValueOnce(new Error('Network unavailable.'))
    vi.mocked(dependencies.api.status).mockResolvedValueOnce({
      ...state,
      active: true,
      masqueradeToken: state.token,
    })

    await expect(model.end('explicit')).resolves.toBe(false)

    expect(dependencies.reloadTo).not.toHaveBeenCalled()
    expect(useStore.getState().masquerade.kind).toBe('active')
    expect(useStore.getState().notice).toEqual({
      message: 'Network unavailable.',
      tone: 'error',
    })
  })

  it('reloads when end transport fails but server status is already inactive', async () => {
    const { model, dependencies } = createHarness()
    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })
    vi.mocked(dependencies.api.end).mockRejectedValueOnce(new Error('Network dropped.'))
    vi.mocked(dependencies.api.status).mockResolvedValueOnce(inactiveStatus)

    await expect(model.end('explicit')).resolves.toBe(true)

    expect(dependencies.reloadTo).toHaveBeenCalledExactlyOnceWith('/')
  })

  it('deduplicates reloads when server-ended recovery fires repeatedly', () => {
    const { model, dependencies } = createHarness()
    setMasqueradeToken(state.token)
    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })

    model.restoreServerEndedProjection()
    model.restoreServerEndedProjection()

    expect(getMasqueradeToken()).toBeNull()
    expect(useStore.getState().masquerade.kind).toBe('active')
    expect(dependencies.reloadTo).toHaveBeenCalledExactlyOnceWith('/')
  })

  it('caps consecutive automatic recovery reloads to prevent reload loops', () => {
    const { model: first, dependencies: firstDeps } = createHarness()
    first.restoreServerEndedProjection()
    expect(firstDeps.reloadTo).toHaveBeenCalledTimes(1)

    const { model: second, dependencies: secondDeps } = createHarness()
    second.restoreServerEndedProjection()
    expect(secondDeps.reloadTo).toHaveBeenCalledTimes(1)

    const { model: third, dependencies: thirdDeps } = createHarness()
    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })
    third.restoreServerEndedProjection()
    expect(thirdDeps.reloadTo).not.toHaveBeenCalled()
    expect(useStore.getState().masquerade).toEqual({ kind: 'inactive' })
    expect(useStore.getState().notice?.tone).toBe('error')
  })

  it('adopts a cold active bootstrap status and publishes masquerade before selecting company', async () => {
    useStore.setState({ activeCompanyId: null })
    const order: string[] = []
    const unsubscribe = useStore.subscribe((next, prev) => {
      if (prev.masquerade.kind !== next.masquerade.kind) {
        order.push(`masquerade:${next.masquerade.kind}`)
      }
      if (prev.activeCompanyId !== next.activeCompanyId) {
        order.push(`company:${next.activeCompanyId}`)
      }
    })
    const { model, dependencies } = createHarness()

    try {
      await model.adoptStatus({
        ...state,
        active: true,
        companyName: 'Wayne Enterprises',
        masqueradeToken: state.token,
      })
    } finally {
      unsubscribe()
    }

    expect(dependencies.readBootstrapCompany).not.toHaveBeenCalled()
    expect(dependencies.reloadTo).not.toHaveBeenCalled()
    expect(getMasqueradeToken()).toBe(state.token)
    expect(useStore.getState().activeCompanyId).toBe('a-studio')
    expect(useStore.getState().companySummaries).toEqual([
      { id: 'a-studio', name: 'Wayne Enterprises', role: 'viewer' },
    ])
    expect(useStore.getState().masquerade.kind).toBe('active')
    expect(order).toEqual(['masquerade:active', 'company:a-studio'])
  })

  it('reloads a warm tab when another tab starts or switches masquerade on the same company', async () => {
    const { model, dependencies } = createHarness()
    await model.adoptStatus(inactiveStatus)

    await model.adoptStatus({
      ...state,
      active: true,
      companyId: 'a-studio',
      companyName: 'Wayne Enterprises',
      masqueradeToken: state.token,
    })

    expect(dependencies.reloadTo).toHaveBeenCalledExactlyOnceWith('/')
    expect(useStore.getState().masquerade).toEqual({ kind: 'inactive' })
  })

  it('reloads when an active local masquerade observes an inactive server status', async () => {
    const { model, dependencies } = createHarness()
    useStore.getState().setMasquerade({ kind: 'active', state, generation: 1 })

    await model.adoptStatus(inactiveStatus)

    expect(useStore.getState().masquerade.kind).toBe('active')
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
