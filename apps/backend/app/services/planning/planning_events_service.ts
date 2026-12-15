/** Listener notified when a company's planning revision commits. */
export interface PlanningRevisionSubscriber {
  readonly userId: string
  readonly sessionId?: number
  onRevision(revision: number): void
  close(): void
}

const MAX_SUBSCRIBERS_PER_USER = 10
const MAX_TOTAL_SUBSCRIBERS = 500

/**
 * In-process pub/sub for committed company planning revisions. The maintenance provider binds one
 * instance as a singleton, so every caller shares one process-wide subscriber table. Subscribers
 * receive only the new integer revision number so they can trigger an authenticated planning
 * refresh without leaking any company data through the broadcast layer.
 */
export class PlanningEventsService {
  #subscribersByCompany = new Map<string, Set<PlanningRevisionSubscriber>>()

  #totalSubscriberCount(): number {
    let total = 0
    for (const listeners of this.#subscribersByCompany.values()) total += listeners.size
    return total
  }

  #removeSubscriber(companyId: string, subscriber: PlanningRevisionSubscriber): void {
    const current = this.#subscribersByCompany.get(companyId)
    if (!current) return
    current.delete(subscriber)
    if (current.size === 0) this.#subscribersByCompany.delete(companyId)
  }

  #closeSubscriber(companyId: string, subscriber: PlanningRevisionSubscriber): void {
    this.#removeSubscriber(companyId, subscriber)
    try {
      subscriber.close()
    } catch {
      // Ignore already-closed streams during cleanup.
    }
  }

  #closeWhere(matches: (subscriber: PlanningRevisionSubscriber) => boolean): void {
    for (const [companyId, listeners] of [...this.#subscribersByCompany.entries()]) {
      for (const subscriber of [...listeners]) {
        if (matches(subscriber)) this.#closeSubscriber(companyId, subscriber)
      }
    }
  }

  /**
   * Register a listener for committed revisions of `companyId`. Enforces per-user (evicting the
   * oldest stream for that user) and global subscriber caps. Returns an idempotent unsubscribe, or
   * `null` if the global subscriber cap has been reached.
   */
  subscribe(companyId: string, subscriber: PlanningRevisionSubscriber): (() => void) | null {
    const userStreams: Array<{ companyId: string; subscriber: PlanningRevisionSubscriber }> = []
    for (const [entryCompanyId, listeners] of this.#subscribersByCompany.entries()) {
      for (const existing of listeners) {
        if (existing.userId === subscriber.userId) {
          userStreams.push({ companyId: entryCompanyId, subscriber: existing })
        }
      }
    }
    while (userStreams.length >= MAX_SUBSCRIBERS_PER_USER) {
      const oldest = userStreams.shift()
      if (!oldest) break
      this.#closeSubscriber(oldest.companyId, oldest.subscriber)
    }
    if (this.#totalSubscriberCount() >= MAX_TOTAL_SUBSCRIBERS) {
      return null
    }
    let listeners = this.#subscribersByCompany.get(companyId)
    if (!listeners) {
      listeners = new Set()
      this.#subscribersByCompany.set(companyId, listeners)
    }
    listeners.add(subscriber)
    return () => this.#removeSubscriber(companyId, subscriber)
  }

  /** Broadcast a committed planning revision to all active subscribers for `companyId`. */
  publish(companyId: string, revision: number): void {
    const listeners = this.#subscribersByCompany.get(companyId)
    if (!listeners || listeners.size === 0) return
    for (const subscriber of [...listeners]) {
      try {
        subscriber.onRevision(revision)
      } catch {
        this.#closeSubscriber(companyId, subscriber)
      }
    }
  }

  /** Close every stream of `userId` (sign-out-everywhere or masquerade start). */
  closeForUser(userId: string): void {
    this.#closeWhere((subscriber) => subscriber.userId === userId)
  }

  /** Close every stream of one sign-in `sessionId` (logout). */
  closeForSession(sessionId: number): void {
    this.#closeWhere((subscriber) => subscriber.sessionId === sessionId)
  }

  /** Close every stream of one member in one company (suspension). */
  closeForCompanyUser(companyId: string, userId: string): void {
    const listeners = this.#subscribersByCompany.get(companyId)
    if (!listeners) return
    for (const subscriber of [...listeners]) {
      if (subscriber.userId === userId) this.#closeSubscriber(companyId, subscriber)
    }
  }

  /** Close every active subscriber stream cleanly (graceful shutdown). */
  closeAll(): void {
    this.#closeWhere(() => true)
    this.#subscribersByCompany.clear()
  }

  /** Number of active subscribers for a company (useful in tests and diagnostics). */
  subscriberCount(companyId?: string): number {
    if (companyId !== undefined) return this.#subscribersByCompany.get(companyId)?.size ?? 0
    return this.#totalSubscriberCount()
  }
}
