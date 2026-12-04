import type { ClientMasqueradeEndReason, MasqueradeState, MasqueradeStatus } from './masqueradeApi'
import type { masqueradeApi } from './masqueradeApi'
import type { ReprojectAccessOptions } from './reprojectAccess'
import type { MasqueradeRuntimeState, StoreState } from '@/store/types'
import {
  publishMasqueradeCompany,
  restoreMasqueradeProjection,
} from './masqueradeProjectionRecovery'
import type { FinishProjectionResult } from './masqueradeProjectionRecovery'

type RefreshOutcome = { kind: 'reloaded' } | { kind: 'failed' }

interface BeginStartInput {
  generation: number
  companyId: string
  targetUserId: string
}

interface EndProjectionInput {
  reason: ClientMasqueradeEndReason
  finish: (state: MasqueradeState) => Promise<FinishProjectionResult>
  failureMessage: string
  options: { onNoState: NoStateMode }
}

type ResumeWrites = () => void
type EndProjectionResult =
  { kind: 'inactive' } | { kind: 'superseded' } | { kind: 'noop' } | { kind: 'failed' }
type NoStateMode = 'succeed' | 'wait'
type EndingRuntime = Extract<MasqueradeRuntimeState, { kind: 'ending' }>
type ProjectionMode = EndingRuntime['projection']

function isSwitchSuccessful(outcome: RefreshOutcome): boolean {
  return outcome.kind === 'reloaded'
}

/** Store and persistence operations required to switch masquerade companies safely. */
export interface MasqueradeModelDependencies {
  suspend: () => ResumeWrites | null
  reproject: (companyId: string, options?: ReprojectAccessOptions) => Promise<boolean>
  switchCompany: (companyId: string | null) => Promise<RefreshOutcome>
  readBootstrapCompany: (companyId: string) => Promise<string | null>
  api: Pick<typeof masqueradeApi, 'end'> & {
    status(companyId?: string): Promise<MasqueradeStatus>
    start(companyId: string, targetUserId: string): Promise<MasqueradeState>
  }
  /** The store state this model reads and writes; the model reaches no other state. */
  readState: () => StoreState
  /** The one writer of the masquerade context proof the data layer sends with each request. */
  setMasqueradeToken: (token: string | null) => void
}

/** Sole owner of the persistence suspension used by identity masquerade transitions. */
export class MasqueradeModel {
  readonly #dependencies: MasqueradeModelDependencies
  #resumeWrites: ResumeWrites | null = null
  #generation = 0

  constructor(dependencies: MasqueradeModelDependencies) {
    this.#dependencies = dependencies
  }

  get #store(): StoreState {
    return this.#dependencies.readState()
  }

  /** Revoke every in-flight projection before an outgoing identity can publish again. */
  invalidate(): void {
    ++this.#generation
    this.#releaseSuspension()
    this.#dependencies.setMasqueradeToken(null)
    this.#store.setMasquerade({ kind: 'inactive' })
  }

  #acquireSuspension(): boolean {
    if (this.#resumeWrites) return true
    this.#resumeWrites = this.#dependencies.suspend()
    return this.#resumeWrites !== null
  }

  #suspendForProjection(projection: ProjectionMode): boolean {
    // Cold bootstrap has no planning context to suspend until a company is selected.
    return (
      (projection === 'cold' && this.#store.activeCompanyId === null) || this.#acquireSuspension()
    )
  }

  #releaseSuspension(): void {
    const resume = this.#resumeWrites
    this.#resumeWrites = null
    resume?.()
  }

  #fail(message: string): false {
    this.#store.setNotice(message, 'error')
    return false
  }

  #ownsRuntime(generation: number, kind: 'starting' | 'active' | 'ending'): boolean {
    const runtime = this.#store.masquerade
    return (
      runtime.kind === kind && runtime.generation === generation && this.#generation === generation
    )
  }

  /** Capture the owning projection so a late status read cannot replace a newer transition. */
  captureStatusReconciliation(): () => boolean {
    const generation = this.#generation
    const companyId = this.#store.activeCompanyId
    const runtime = this.#store.masquerade
    return () =>
      this.#generation === generation &&
      this.#store.activeCompanyId === companyId &&
      this.#store.masquerade === runtime
  }

  async #reconcileStatusAfterContextError(): Promise<void> {
    const isCurrent = this.captureStatusReconciliation()
    try {
      const status = await this.#dependencies.api.status(this.#store.activeCompanyId ?? undefined)
      if (isCurrent()) await this.adoptStatus(status)
    } catch (error) {
      console.warn('Masquerade context status could not be reconciled', error)
    }
  }

  #beginStart({ generation, companyId, targetUserId }: BeginStartInput): boolean {
    if (!this.#store.planningReadyForReplacement()) {
      return this.#fail(
        'Finish loading or resolving company changes before starting View as member.'
      )
    }
    if (!this.#acquireSuspension()) {
      return this.#fail(
        'Finish loading or resolving company changes before starting View as member.'
      )
    }
    this.#store.setMasquerade({
      kind: 'starting',
      pending: { companyId, targetUserId },
      generation,
      projection: 'warm',
    })
    return true
  }

  async #failOwnedStart(generation: number, error: unknown): Promise<false> {
    const runtime = this.#store.masquerade
    if (
      runtime.kind !== 'starting' ||
      runtime.generation !== generation ||
      this.#generation !== generation
    ) {
      return false
    }
    this.#releaseSuspension()
    this.#store.setMasquerade({ kind: 'inactive' })
    this.#fail(error instanceof Error ? error.message : 'View as member could not be started.')
    if (runtime.contextRefused) await this.#reconcileStatusAfterContextError()
    return false
  }

  async #finishStartProjection(
    generation: number,
    companyId: string,
    state: MasqueradeState
  ): Promise<boolean> {
    try {
      const projected = await this.#dependencies.reproject(companyId, {
        includeCompanySummaries: false,
      })
      if (!this.#ownsRuntime(generation, 'starting')) return false
      if (!projected) {
        return this.#fail(
          'View as member started, but its data could not be loaded. Retry or end it.'
        )
      }
    } catch (error) {
      // A failed target projection must remain visible only to its owning masquerade generation.
      if (!this.#ownsRuntime(generation, 'starting')) return false
      console.error('Masquerade target projection could not be loaded', error)
      return this.#fail(
        'View as member started, but its data could not be loaded. Retry or end it.'
      )
    }
    publishMasqueradeCompany(this.#store, state)
    this.#store.setMasquerade({ kind: 'active', state, generation, projection: 'warm' })
    return true
  }

  async start(
    companyId: string,
    targetUserId: string,
    navigate?: (to: string) => void
  ): Promise<boolean> {
    if (this.#store.masquerade.kind !== 'inactive') {
      return this.#fail('End the current View as member before starting another.')
    }
    const generation = ++this.#generation
    if (!this.#beginStart({ generation, companyId, targetUserId })) return false
    let state: MasqueradeState
    try {
      state = await this.#dependencies.api.start(companyId, targetUserId)
    } catch (error) {
      // Preserve start-generation ownership while surfacing a refused or failed masquerade start.
      return this.#failOwnedStart(generation, error)
    }
    if (!this.#ownsRuntime(generation, 'starting')) return false
    this.#dependencies.setMasqueradeToken(state.token)
    this.#store.setMasquerade({
      kind: 'starting',
      pending: { companyId, targetUserId },
      state,
      generation,
      projection: 'warm',
    })
    const started = await this.#finishStartProjection(generation, companyId, state)
    // Leave the Team page, which shows only a restriction card while viewing as a member.
    if (started) navigate?.('/')
    return started
  }

  async retryProjection(): Promise<boolean> {
    const runtime = this.#store.masquerade
    if (runtime.kind === 'inactive') return false
    const state = runtime.state
    if (!state) return false
    const generation = runtime.generation
    if (runtime.projection === 'cold' && this.#store.activeCompanyId === null) {
      return runtime.kind === 'starting' && this.#loadColdProjection(state, generation)
    }
    if (!this.#suspendForProjection(runtime.projection)) {
      return this.#fail(
        'Finish loading or resolving company changes before retrying View as member.'
      )
    }
    try {
      const projected = await this.#dependencies.reproject(state.companyId, {
        includeCompanySummaries: false,
      })
      if (!this.#ownsRuntime(generation, runtime.kind)) return false
      if (!projected) {
        return this.#fail('View as member could not be loaded.')
      }
    } catch (error) {
      // Keep a failed projection retry visible without letting an older generation overwrite the current view.
      if (!this.#ownsRuntime(generation, runtime.kind)) return false
      console.error('Masquerade projection retry failed', error)
      return this.#fail('View as member could not be loaded.')
    }
    publishMasqueradeCompany(this.#store, state)
    this.#store.setMasquerade({ kind: 'active', state, generation, projection: 'warm' })
    return true
  }

  async end(
    reason: ClientMasqueradeEndReason = 'explicit',
    navigate?: (to: string) => void
  ): Promise<boolean> {
    const runtime = this.#store.masquerade
    // A selected company can still lack a trustworthy projection after its first canonical read fails.
    // Once End is confirmed, show company recovery rather than expose that unread projection.
    const cold = runtime.kind !== 'inactive' && runtime.projection === 'cold'
    const ended = await this.#endProjection({
      reason,
      finish: async (state) => {
        if (cold) {
          return this.#restoreColdProjection()
        }
        if (!(await this.#dependencies.reproject(state.companyId))) {
          return {
            kind: 'failed',
            message: 'The real account view could not be restored. Retry ending View as member.',
          }
        }
        return { kind: 'finished' }
      },
      failureMessage: 'View as member could not be ended.',
      options: { onNoState: 'succeed' },
    })
    if (ended.kind === 'inactive') navigate?.('/')
    return ended.kind !== 'failed'
  }

  async transitionCompany(companyId: string | null): Promise<boolean> {
    const runtime = this.#store.masquerade
    if (runtime.kind === 'inactive') {
      return isSwitchSuccessful(await this.#dependencies.switchCompany(companyId))
    }
    const ended = await this.#endProjection({
      reason: 'company_switch',
      finish: async () => {
        const outcome = await this.#dependencies.switchCompany(companyId)
        if (!isSwitchSuccessful(outcome)) {
          return { kind: 'failed', message: 'The selected company could not be loaded.' }
        }
        return { kind: 'finished' }
      },
      failureMessage: 'The company switch could not be completed.',
      options: { onNoState: 'wait' },
    })
    if (ended.kind === 'superseded') {
      return this.#fail('A newer View as member is active. End it before switching companies.')
    }
    return ended.kind === 'inactive'
  }

  async #endProjection({
    reason,
    finish,
    failureMessage,
    options,
  }: EndProjectionInput): Promise<EndProjectionResult> {
    const runtime = this.#store.masquerade
    if (runtime.kind === 'inactive' || !runtime.state) {
      if (options.onNoState === 'succeed') return { kind: 'noop' }
      this.#fail('Wait for the current View as member change to finish.')
      return { kind: 'failed' }
    }
    const { state } = runtime
    if (!this.#suspendForProjection(runtime.projection)) {
      this.#fail('Finish loading or resolving company changes before ending View as member.')
      return { kind: 'failed' }
    }
    const generation = ++this.#generation
    const ending: EndingRuntime = {
      kind: 'ending',
      state,
      generation,
      projection: runtime.projection,
    }
    this.#store.setMasquerade(ending)
    try {
      await this.#dependencies.api.end(state.token, reason)
      if (!this.#ownsRuntime(generation, 'ending')) return { kind: 'superseded' }
      const projection = await this.#restoreEndingProjection(ending, finish)
      if (projection.kind === 'active') {
        await this.retryProjection()
        return { kind: 'superseded' }
      }
      if (projection.kind === 'superseded') return { kind: 'superseded' }
      if (projection.kind === 'failed') return { kind: 'failed' }
      this.#releaseSuspension()
      this.#store.setMasquerade({ kind: 'inactive' })
      return { kind: 'inactive' }
    } catch (error) {
      // Return a typed failed outcome only to the owning end generation so stale completions cannot change current recovery state.
      if (!this.#ownsRuntime(generation, 'ending')) return { kind: 'superseded' }
      this.#fail(error instanceof Error ? error.message : failureMessage)
      try {
        const projection = await this.#restoreEndingProjection(ending, finish)
        if (projection.kind === 'superseded') return { kind: 'superseded' }
        if (projection.kind === 'failed') return { kind: 'failed' }
        if (projection.kind === 'active') {
          return (await this.retryProjection()) ? { kind: 'superseded' } : { kind: 'failed' }
        }
        if (!this.#ownsRuntime(generation, 'ending')) return { kind: 'superseded' }
        this.#releaseSuspension()
        this.#store.setMasquerade({ kind: 'inactive' })
        return { kind: 'inactive' }
      } catch (reconciliationError) {
        console.warn('Masquerade end status could not be reconciled', reconciliationError)
      }
      return { kind: 'failed' }
    }
  }

  /** Adopt status before PermissionProvider publishes an effective role, preventing a writable frame. */
  async adoptStatus(status: MasqueradeStatus): Promise<void> {
    const current = this.#store.masquerade
    // The ending transition owns its authoritative status check and the proof it publishes.
    if (current.kind === 'ending') return
    if (status.active) {
      await this.#adoptActiveStatus(status, current)
      return
    }
    if (current.kind === 'inactive') {
      this.#dependencies.setMasqueradeToken(status.masqueradeToken)
      return
    }
    // While the start request is in flight, it owns the next proof.
    if (!current.state) return
    if (current.projection === 'cold' && this.#store.activeCompanyId === null) {
      ++this.#generation
      this.#dependencies.setMasqueradeToken(status.masqueradeToken)
      this.#store.setMasquerade({ kind: 'inactive' })
      return
    }
    this.#dependencies.setMasqueradeToken(status.masqueradeToken)
    this.restoreServerEndedProjection()
  }

  async #adoptActiveStatus(
    status: Extract<MasqueradeStatus, { active: true }>,
    current: Exclude<MasqueradeRuntimeState, { kind: 'ending' }>
  ): Promise<void> {
    // A membership invalidation triggered by our own reproject cannot publish active before
    // its canonical read completes.
    if (current.kind === 'starting' && current.state?.token === status.token) {
      if (!this.#resumeWrites) await this.retryProjection()
      return
    }
    if (
      current.kind === 'active' &&
      current.state.token === status.token &&
      current.state.companyId === status.companyId &&
      current.state.targetUserId === status.targetUserId &&
      current.state.effectiveRole === status.effectiveRole
    ) {
      return
    }
    const generation = ++this.#generation
    const projection =
      current.kind === 'starting'
        ? current.projection
        : this.#store.activeCompanyId === null
          ? 'cold'
          : 'warm'
    this.#store.setMasquerade({
      kind: 'starting',
      pending: { companyId: status.companyId, targetUserId: status.targetUserId },
      state: status,
      generation,
      projection,
    })
    if (!this.#ownsRuntime(generation, 'starting')) return
    this.#dependencies.setMasqueradeToken(status.masqueradeToken)
    if (!this.#suspendForProjection(projection)) {
      this.#fail('Finish loading or resolving company changes before entering View as member.')
      return
    }
    if (projection === 'cold') {
      await this.#loadColdProjection(status, generation)
      return
    }
    await this.#finishStartProjection(generation, status.companyId, status)
  }

  async #loadColdProjection(state: MasqueradeState, generation: number): Promise<boolean> {
    try {
      const name =
        typeof state.companyName === 'string' && state.companyName.length > 0
          ? state.companyName
          : await this.#dependencies.readBootstrapCompany(state.companyId)
      if (!this.#ownsRuntime(generation, 'starting')) return false
      if (name === null) {
        return this.#fail('View as member could not be loaded. Retry or end it.')
      }
      this.#store.setCompanySummaries({
        list: [{ id: state.companyId, name, role: state.effectiveRole }],
        complete: true,
      })
      const switchedFromEmpty = this.#store.activeCompanyId === null
      this.#store.setActiveCompany(state.companyId)
      if (
        !(await this.#dependencies.reproject(state.companyId, {
          includeCompanySummaries: false,
          fresh: !switchedFromEmpty,
        }))
      ) {
        if (this.#ownsRuntime(generation, 'starting')) {
          return this.#fail('View as member could not be loaded. Retry or end it.')
        }
        return false
      }
      if (!this.#ownsRuntime(generation, 'starting')) return false
      if (!this.#acquireSuspension()) {
        return this.#fail('View as member could not be loaded. Retry or end it.')
      }
      publishMasqueradeCompany(this.#store, state)
      const loadedName =
        this.#store.data.companies.find((company) => company.id === state.companyId)?.name ?? name
      this.#store.setCompanySummaries({
        list: [{ id: state.companyId, name: loadedName, role: state.effectiveRole }],
        complete: true,
      })
      this.#store.setMasquerade({ kind: 'active', state, generation, projection: 'warm' })
      return true
    } catch (error) {
      if (!this.#ownsRuntime(generation, 'starting')) return false
      console.error('Masquerade projection could not be loaded', error)
      return this.#fail('View as member could not be loaded. Retry or end it.')
    }
  }

  /** A projected read reported that server-side revalidation ended this session's masquerade. */
  restoreServerEndedProjection(): void {
    const runtime = this.#store.masquerade
    if (runtime.kind === 'inactive') {
      void this.#reconcileStatusAfterContextError()
      return
    }
    if (runtime.kind === 'ending') return
    const state = runtime.state
    if (!state) {
      // The pending start owns its proof until the request settles. If it is refused, read
      // status after releasing that ownership instead of adopting an in-flight status reply.
      if (!runtime.contextRefused) this.#store.setMasquerade({ ...runtime, contextRefused: true })
      return
    }
    const { projection } = runtime
    if (!this.#suspendForProjection(projection)) return
    const generation = ++this.#generation
    const ending: EndingRuntime = { kind: 'ending', state, generation, projection }
    this.#store.setMasquerade(ending)
    void this.#restoreAfterServerEnd(ending)
  }

  async #restoreColdProjection(): Promise<FinishProjectionResult> {
    const outcome = await this.#dependencies.switchCompany(null)
    return isSwitchSuccessful(outcome)
      ? { kind: 'finished' }
      : {
          kind: 'failed',
          message: 'The real account view could not be restored. Retry ending View as member.',
        }
  }

  /** Reconcile an ending mode with the server; callers differ only in how they restore the real view. */
  #restoreEndingProjection(
    { state, generation, projection }: EndingRuntime,
    restoreProjection: (state: MasqueradeState) => Promise<FinishProjectionResult>
  ) {
    return restoreMasqueradeProjection({
      state,
      adoptMasqueradeToken: this.#dependencies.setMasqueradeToken,
      readStatus: () => this.#dependencies.api.status(this.#store.activeCompanyId ?? undefined),
      isCurrent: () => this.#ownsRuntime(generation, 'ending'),
      publishActive: (status) =>
        this.#store.setMasquerade({
          kind: 'starting',
          pending: { companyId: status.companyId, targetUserId: status.targetUserId },
          state: status,
          generation,
          projection,
        }),
      restoreProjection,
      onProjectionFailure: (message) => this.#fail(message),
    })
  }

  async #restoreAfterServerEnd(ending: EndingRuntime): Promise<void> {
    const { generation } = ending
    try {
      const projection = await this.#restoreEndingProjection(ending, async (current) =>
        ending.projection === 'cold'
          ? this.#restoreColdProjection()
          : (await this.#dependencies.reproject(current.companyId))
            ? { kind: 'finished' }
            : {
                kind: 'failed',
                message:
                  'View as member ended, but the real account view could not be restored. Retry.',
              }
      )
      if (projection.kind === 'active') {
        await this.retryProjection()
        return
      }
      if (projection.kind !== 'restored') return
    } catch (error) {
      // A completed remote end still needs visible recovery if reloading the real company fails.
      if (!this.#ownsRuntime(generation, 'ending')) return
      console.error('The real account projection could not be restored', error)
      this.#fail('View as member ended, but the real account view could not be restored. Retry.')
      return
    }
    if (!this.#ownsRuntime(generation, 'ending')) return
    this.#releaseSuspension()
    this.#store.setMasquerade({ kind: 'inactive' })
  }
}
