import type { ClientMasqueradeEndReason, MasqueradeState, MasqueradeStatus } from './masqueradeApi'
import type { masqueradeApi } from './masqueradeApi'
import type { StoreState } from '@/store/types'

type RefreshOutcome = { kind: 'reloaded' } | { kind: 'failed' }

/** Dependencies required to coordinate masquerade transitions via clean page reloads. */
export interface MasqueradeModelDependencies {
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
  /** Performs a full browser navigation so masquerade boundaries start from a clean SPA load. */
  reloadTo: (path: string) => void
}

/**
 * Coordinates View as member transitions and cold-boot adoption. Starting, ending, or recovering
 * from a server-ended masquerade performs a full page reload to `/` so permissions, caches, and
 * planning state always bootstrap cleanly from the server.
 */
export class MasqueradeModel {
  readonly #dependencies: MasqueradeModelDependencies
  #generation = 0
  #reloading = false

  constructor(dependencies: MasqueradeModelDependencies) {
    this.#dependencies = dependencies
  }

  get #store(): StoreState {
    return this.#dependencies.readState()
  }

  /** Revoke every in-flight status adoption before an outgoing identity can publish again. */
  invalidate(): void {
    ++this.#generation
    this.#reloading = false
    this.#dependencies.setMasqueradeToken(null)
    this.#store.setMasquerade({ kind: 'inactive' })
  }

  #fail(message: string): false {
    this.#store.setNotice(message, 'error')
    return false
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

  /** Starts View as member on the server and reloads into the target member's clean view. */
  async start(companyId: string, targetUserId: string): Promise<boolean> {
    if (this.#store.masquerade.kind !== 'inactive') {
      return this.#fail('End the current View as member before starting another.')
    }
    try {
      const state = await this.#dependencies.api.start(companyId, targetUserId)
      this.#dependencies.setMasqueradeToken(state.token)
      this.#reloading = true
      this.#dependencies.reloadTo('/')
      return true
    } catch (error) {
      return this.#fail(
        error instanceof Error ? error.message : 'View as member could not be started.'
      )
    }
  }

  /** Ends View as member on the server and reloads back into the real user's clean view. */
  async end(reason: ClientMasqueradeEndReason = 'explicit'): Promise<boolean> {
    const runtime = this.#store.masquerade
    if (runtime.kind !== 'active') return true
    try {
      await this.#dependencies.api.end(runtime.state.token, reason)
      this.#dependencies.setMasqueradeToken(null)
      this.#store.setMasquerade({ kind: 'inactive' })
      this.#reloading = true
      this.#dependencies.reloadTo('/')
      return true
    } catch (error) {
      return this.#fail(
        error instanceof Error ? error.message : 'View as member could not be ended.'
      )
    }
  }

  /**
   * Adopts authoritative server masquerade status during bootstrap or deadline reconciliation.
   * Cold-booting an active masquerade seeds the viewed company without reloading; observing an
   * inactive server status while locally active triggers a clean reload back to the real session.
   */
  async adoptStatus(status: MasqueradeStatus): Promise<void> {
    this.#dependencies.setMasqueradeToken(status.masqueradeToken)
    const runtime = this.#store.masquerade
    if (!status.active) {
      if (runtime.kind === 'active') {
        this.restoreServerEndedProjection()
      }
      return
    }
    if (runtime.kind === 'active' && runtime.state.token === status.token) {
      this.#store.setMasquerade({ ...runtime, state: status })
      return
    }
    const generation = ++this.#generation
    if (this.#store.activeCompanyId === null) {
      const companyName =
        status.companyName ?? (await this.#dependencies.readBootstrapCompany(status.companyId))
      if (this.#generation !== generation) return
      if (companyName !== null) {
        this.#store.setCompanySummaries({
          list: [{ id: status.companyId, name: companyName, role: status.effectiveRole }],
          complete: true,
        })
      }
      this.#store.setActiveCompany(status.companyId)
    } else if (this.#store.activeCompanyId !== status.companyId) {
      this.#reloading = true
      this.#dependencies.reloadTo('/')
      return
    }
    this.#store.setMasquerade({ kind: 'active', state: status, generation })
  }

  /** Recovers from a server-ended or mismatched masquerade context by reloading cleanly. */
  restoreServerEndedProjection(): void {
    if (this.#reloading) return
    this.#reloading = true
    ++this.#generation
    this.#dependencies.setMasqueradeToken(null)
    this.#store.setMasquerade({ kind: 'inactive' })
    this.#dependencies.reloadTo('/')
  }

  /** Switches the active company outside masquerade mode. */
  async transitionCompany(companyId: string | null): Promise<boolean> {
    if (this.#store.masquerade.kind !== 'inactive') return false
    const outcome = await this.#dependencies.switchCompany(companyId)
    return outcome.kind === 'reloaded'
  }
}
