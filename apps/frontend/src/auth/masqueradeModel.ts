import type { ClientMasqueradeEndReason, MasqueradeState, MasqueradeStatus } from './masqueradeApi'
import type { masqueradeApi } from './masqueradeApi'
import type { StoreState } from '@/store/types'

type RefreshOutcome = { kind: 'reloaded' } | { kind: 'failed' }

const RECOVERY_RELOAD_STORAGE_KEY = 'capacitylens:masquerade-recovery-reloads'
const RECOVERY_RELOAD_WINDOW_MS = 10_000
const RECOVERY_RELOAD_MAX_ATTEMPTS = 2

function readRecoveryReloadTimestamps(now: number): number[] {
  try {
    const raw = window.sessionStorage.getItem(RECOVERY_RELOAD_STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (value): value is number =>
        typeof value === 'number' &&
        Number.isFinite(value) &&
        now - value < RECOVERY_RELOAD_WINDOW_MS
    )
  } catch {
    return []
  }
}

function recordRecoveryReloadAttempt(now: number): boolean {
  const recent = readRecoveryReloadTimestamps(now)
  if (recent.length >= RECOVERY_RELOAD_MAX_ATTEMPTS) return false
  try {
    window.sessionStorage.setItem(RECOVERY_RELOAD_STORAGE_KEY, JSON.stringify([...recent, now]))
  } catch {
    // Ignore restricted sessionStorage environments; proceed with reload.
  }
  return true
}

function clearRecoveryReloadAttempts(): void {
  try {
    window.sessionStorage.removeItem(RECOVERY_RELOAD_STORAGE_KEY)
  } catch {
    // Ignore restricted sessionStorage environments.
  }
}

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
 * from a server-ended or cross-tab masquerade change performs a full page reload to `/` so
 * permissions, caches, and planning state always bootstrap cleanly from the server.
 */
export class MasqueradeModel {
  readonly #dependencies: MasqueradeModelDependencies
  #generation = 0
  #reloading = false
  #transitioning = false
  #hasBootstrapped = false

  constructor(dependencies: MasqueradeModelDependencies) {
    this.#dependencies = dependencies
  }

  get #store(): StoreState {
    return this.#dependencies.readState()
  }

  /** Whether an intentional masquerade boundary reload is already underway. */
  isReloading(): boolean {
    return this.#reloading
  }

  /** Revoke every in-flight status adoption before an outgoing identity can publish again. */
  invalidate(): void {
    ++this.#generation
    this.#reloading = false
    this.#transitioning = false
    this.#hasBootstrapped = false
    this.#dependencies.setMasqueradeToken(null)
    this.#store.setMasquerade({ kind: 'inactive' })
  }

  #fail(message: string): false {
    this.#store.setNotice(message, 'error')
    return false
  }

  #triggerReload(): void {
    if (this.#reloading) return
    ++this.#generation
    this.#reloading = true
    this.#dependencies.reloadTo('/')
  }

  /**
   * Capture the owning projection before a status request so a late read cannot replace a newer
   * transition.
   */
  captureStatusReconciliation(): () => boolean {
    const generation = this.#generation
    const companyId = this.#store.activeCompanyId
    const runtime = this.#store.masquerade
    return () =>
      !this.#reloading &&
      this.#generation === generation &&
      this.#store.activeCompanyId === companyId &&
      this.#store.masquerade === runtime
  }

  /** Starts View as member on the server and reloads into the target member's clean view. */
  async start(companyId: string, targetUserId: string): Promise<boolean> {
    if (this.#reloading || this.#transitioning) return false
    if (this.#store.masquerade.kind !== 'inactive') {
      return this.#fail('End the current View as member before starting another.')
    }
    if (this.#store.planning.phase.kind === 'writing') {
      return this.#fail(
        'Wait for pending schedule changes to finish before starting View as member.'
      )
    }
    const generation = ++this.#generation
    this.#transitioning = true
    try {
      const state = await this.#dependencies.api.start(companyId, targetUserId)
      if (this.#generation !== generation) return false
      clearRecoveryReloadAttempts()
      this.#dependencies.setMasqueradeToken(state.token)
      this.#triggerReload()
      return true
    } catch (error) {
      if (this.#generation !== generation) return false
      try {
        const reconciled = await this.#dependencies.api.status(companyId)
        if (this.#generation !== generation) return false
        if (reconciled.active) {
          clearRecoveryReloadAttempts()
          this.#dependencies.setMasqueradeToken(reconciled.masqueradeToken)
          this.#triggerReload()
          return true
        }
      } catch {
        // Fall through to report the original start error.
      }
      if (this.#generation !== generation) return false
      return this.#fail(
        error instanceof Error ? error.message : 'View as member could not be started.'
      )
    } finally {
      if (this.#generation === generation) {
        this.#transitioning = false
      }
    }
  }

  /** Ends View as member on the server and reloads back into the real user's clean view. */
  async end(reason: ClientMasqueradeEndReason = 'explicit'): Promise<boolean> {
    if (this.#reloading || this.#transitioning) return false
    const runtime = this.#store.masquerade
    if (runtime.kind !== 'active') return true
    const generation = ++this.#generation
    this.#transitioning = true
    try {
      await this.#dependencies.api.end(runtime.state.token, reason)
      if (this.#generation !== generation) return false
      clearRecoveryReloadAttempts()
      this.#dependencies.setMasqueradeToken(null)
      // Keep the read-only masquerade state active until navigation tears down this document so
      // real-user permissions do not flash before unload completes.
      this.#triggerReload()
      return true
    } catch (error) {
      if (this.#generation !== generation) return false
      try {
        const reconciled = await this.#dependencies.api.status(runtime.state.companyId)
        if (this.#generation !== generation) return false
        if (!reconciled.active) {
          clearRecoveryReloadAttempts()
          this.#dependencies.setMasqueradeToken(null)
          this.#triggerReload()
          return true
        }
      } catch {
        // Fall through to report the original end error.
      }
      if (this.#generation !== generation) return false
      return this.#fail(
        error instanceof Error ? error.message : 'View as member could not be ended.'
      )
    } finally {
      if (this.#generation === generation) {
        this.#transitioning = false
      }
    }
  }

  /**
   * Adopts authoritative server masquerade status during bootstrap or deadline reconciliation.
   * Cold-booting an active masquerade seeds the viewed company without reloading; observing any
   * identity boundary change on a warm tab triggers a clean reload so caches never bleed across
   * roles or users.
   */
  async adoptStatus(status: MasqueradeStatus): Promise<void> {
    if (this.#reloading) return
    this.#dependencies.setMasqueradeToken(status.masqueradeToken)
    const runtime = this.#store.masquerade
    if (!status.active) {
      if (runtime.kind === 'active') {
        this.restoreServerEndedProjection()
        return
      }
      this.#hasBootstrapped = true
      clearRecoveryReloadAttempts()
      return
    }
    if (runtime.kind === 'active' && runtime.state.token === status.token) {
      this.#store.setMasquerade({ ...runtime, state: status })
      this.#hasBootstrapped = true
      clearRecoveryReloadAttempts()
      return
    }
    if (this.#hasBootstrapped) {
      // Another tab started or switched masquerade while this tab already holds a company's
      // caches and route state; reload cleanly instead of swapping identity in place.
      this.#triggerReload()
      return
    }
    const generation = ++this.#generation
    if (this.#store.activeCompanyId !== status.companyId) {
      const companyName =
        status.companyName ?? (await this.#dependencies.readBootstrapCompany(status.companyId))
      if (this.#generation !== generation) return
      if (companyName !== null) {
        this.#store.setCompanySummaries({
          list: [{ id: status.companyId, name: companyName, role: status.effectiveRole }],
          complete: true,
        })
      }
      // Publish active masquerade BEFORE selecting the active company so downstream subscribers
      // (such as planning feeds) immediately observe the read-only masquerade boundary.
      this.#store.setMasquerade({ kind: 'active', state: status })
      this.#store.setActiveCompany(status.companyId)
    } else {
      if (status.companyName) {
        this.#store.setCompanySummaries({
          list: [{ id: status.companyId, name: status.companyName, role: status.effectiveRole }],
          complete: true,
        })
      }
      this.#store.setMasquerade({ kind: 'active', state: status })
    }
    this.#hasBootstrapped = true
    clearRecoveryReloadAttempts()
  }

  /** Recovers from a server-ended or mismatched masquerade context by reloading cleanly. */
  restoreServerEndedProjection(): void {
    if (this.#reloading) return
    ++this.#generation
    this.#transitioning = false
    this.#dependencies.setMasqueradeToken(null)
    if (!recordRecoveryReloadAttempt(Date.now())) {
      this.#store.setMasquerade({ kind: 'inactive' })
      this.#fail(
        'View as member could not be reconciled automatically. Reload the page to continue.'
      )
      return
    }
    // Keep the read-only masquerade state intact until the reload completes so real-user edit
    // controls never flash before navigation unloads the current document.
    this.#triggerReload()
  }

  /** Switches the active company outside masquerade mode. */
  async transitionCompany(companyId: string | null): Promise<boolean> {
    if (this.#reloading || this.#store.masquerade.kind !== 'inactive') return false
    const outcome = await this.#dependencies.switchCompany(companyId)
    return outcome.kind === 'reloaded'
  }
}
