import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { subscribePlanningEvents } from './planningEvents'
import { useStore } from '@/store/useStore'
import { resetStoreWithCompany } from '@/test/fixtures'
import { masqueradeGrantFor } from '@/test/permissionGrants'

class FakeEventSource extends EventTarget {
  static instances: FakeEventSource[] = []
  readonly url: string
  readonly options: EventSourceInit | undefined
  closed = false

  constructor(url: string | URL, options?: EventSourceInit) {
    super()
    this.url = String(url)
    this.options = options
    FakeEventSource.instances.push(this)
  }

  emitRevision(data: string): void {
    this.dispatchEvent(new MessageEvent('revision', { data }))
  }

  close(): void {
    this.closed = true
  }
}

describe('subscribePlanningEvents', () => {
  const originalEventSource = globalThis.EventSource
  let originalRefresh: typeof useStore.getState extends () => infer S
    ? S extends { refreshPlanning: infer R }
      ? R
      : never
    : never

  beforeEach(async () => {
    FakeEventSource.instances = []
    vi.stubGlobal('EventSource', FakeEventSource)
    await resetStoreWithCompany()
    originalRefresh = useStore.getState().refreshPlanning
    useStore.setState({ masquerade: { kind: 'inactive' } })
  })

  afterEach(() => {
    useStore.setState({
      refreshPlanning: originalRefresh,
      masquerade: { kind: 'inactive' },
    })
    vi.restoreAllMocks()
    vi.stubGlobal('EventSource', originalEventSource)
  })

  it('opens an EventSource for the active company and quietly refreshes on newer revisions', () => {
    const refreshSpy = vi.fn().mockResolvedValue(true)
    useStore.setState({ refreshPlanning: refreshSpy })
    const companyId = useStore.getState().activeCompanyId
    if (!companyId) throw new Error('Expected activeCompanyId')
    const currentRevision = useStore.getState().planning.revision ?? 1

    const unsubscribe = subscribePlanningEvents()
    expect(FakeEventSource.instances).toHaveLength(1)
    const [source] = FakeEventSource.instances
    if (!source) throw new Error('Expected EventSource instance')
    expect(source.url).toBe(`/api/v1/companies/${encodeURIComponent(companyId)}/planning/events`)
    expect(source.options).toEqual({ withCredentials: true })

    // Equal or older revisions and malformed payloads do not refresh.
    source.emitRevision(JSON.stringify({ revision: currentRevision }))
    source.emitRevision(JSON.stringify({ revision: Math.max(0, currentRevision - 1) }))
    source.emitRevision('not-json')
    expect(refreshSpy).not.toHaveBeenCalled()

    // Newer revision triggers a quiet fresh refresh.
    source.emitRevision(JSON.stringify({ revision: currentRevision + 1 }))
    expect(refreshSpy).toHaveBeenCalledTimes(1)
    expect(refreshSpy).toHaveBeenCalledWith({ quiet: true, fresh: true })

    // Events while a local write is in flight are deferred until planning returns to ready.
    useStore.setState((state) => ({
      planning: {
        ...state.planning,
        phase: {
          kind: 'writing',
          write: {
            kind: 'new',
            execution: {
              mutationId: 'm-in-flight',
              baseRevision: currentRevision,
              intent: { operation: 'allocation.delete', id: 'alloc-1' },
            },
          },
          readError: null,
        },
      },
    }))
    source.emitRevision(JSON.stringify({ revision: currentRevision + 5 }))
    expect(refreshSpy).toHaveBeenCalledTimes(1)

    // Once the local write finishes behind the deferred revision, catch-up fires immediately.
    useStore.setState((state) => ({
      planning: {
        ...state.planning,
        revision: currentRevision + 1,
        phase: { kind: 'ready', lastWrite: null },
      },
    }))
    expect(refreshSpy).toHaveBeenCalledTimes(2)
    expect(refreshSpy).toHaveBeenLastCalledWith({ quiet: true, fresh: true })

    unsubscribe()
    expect(source.closed).toBe(true)
  })

  it('skips and closes EventSource while View as member is active', () => {
    const unsubscribe = subscribePlanningEvents()
    expect(FakeEventSource.instances).toHaveLength(1)
    const [source] = FakeEventSource.instances
    if (!source) throw new Error('Expected EventSource instance')
    const activeCompanyId = useStore.getState().activeCompanyId
    if (!activeCompanyId) throw new Error('Expected activeCompanyId')

    useStore.setState({
      masquerade: {
        kind: 'active',
        projection: 'warm',
        generation: 1,
        state: {
          companyId: activeCompanyId,
          targetUserId: 'member-1',
          targetName: 'Diana Prince',
          effectiveRole: 'viewer',
          ...masqueradeGrantFor('viewer'),
          startedAt: '2026-09-01T10:00:00.000Z',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          token: 'masq-token',
        },
      },
    })
    expect(source.closed).toBe(true)
    expect(FakeEventSource.instances).toHaveLength(1)

    unsubscribe()
  })
})
