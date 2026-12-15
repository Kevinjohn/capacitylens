/** Listener notified when a company's planning revision commits. */
export interface PlanningRevisionSubscriber {
  readonly userId: string
  readonly sessionId?: number
  onRevision(revision: number): void
  close(): void
}

const MAX_SUBSCRIBERS_PER_USER = 10
const MAX_TOTAL_SUBSCRIBERS = 500

const subscribersByCompany = new Map<string, Set<PlanningRevisionSubscriber>>()

function totalSubscriberCount(): number {
  let total = 0
  for (const listeners of subscribersByCompany.values()) total += listeners.size
  return total
}

function removeSubscriber(companyId: string, subscriber: PlanningRevisionSubscriber): void {
  const current = subscribersByCompany.get(companyId)
  if (!current) return
  current.delete(subscriber)
  if (current.size === 0) subscribersByCompany.delete(companyId)
}

function closeSubscriber(companyId: string, subscriber: PlanningRevisionSubscriber): void {
  removeSubscriber(companyId, subscriber)
  try {
    subscriber.close()
  } catch {
    // Ignore already-closed streams during cleanup.
  }
}

/** Broadcast a committed planning revision to all active subscribers for `companyId`. */
export function publishPlanningRevision(companyId: string, revision: number): void {
  const listeners = subscribersByCompany.get(companyId)
  if (!listeners || listeners.size === 0) return
  for (const subscriber of [...listeners]) {
    try {
      subscriber.onRevision(revision)
    } catch {
      closeSubscriber(companyId, subscriber)
    }
  }
}

/** Close all open planning SSE streams belonging to `userId` (e.g. sign-out-everywhere or masquerade). */
export function closePlanningEventStreamsForUser(userId: string): void {
  for (const [companyId, listeners] of [...subscribersByCompany.entries()]) {
    for (const subscriber of [...listeners]) {
      if (subscriber.userId === userId) closeSubscriber(companyId, subscriber)
    }
  }
}

/** Close all open planning SSE streams belonging to one sign-in `sessionId` (e.g. logout). */
export function closePlanningEventStreamsForSession(sessionId: number): void {
  for (const [companyId, listeners] of [...subscribersByCompany.entries()]) {
    for (const subscriber of [...listeners]) {
      if (subscriber.sessionId === sessionId) closeSubscriber(companyId, subscriber)
    }
  }
}

/** Close all open planning SSE streams for one member in one company (e.g. suspension). */
export function closePlanningEventStreamsForCompanyUser(companyId: string, userId: string): void {
  const listeners = subscribersByCompany.get(companyId)
  if (!listeners) return
  for (const subscriber of [...listeners]) {
    if (subscriber.userId === userId) closeSubscriber(companyId, subscriber)
  }
}

/** Close every active subscriber stream cleanly (used during graceful shutdown). */
export function closeAllPlanningEventStreams(): void {
  for (const [companyId, listeners] of [...subscribersByCompany.entries()]) {
    for (const subscriber of [...listeners]) {
      closeSubscriber(companyId, subscriber)
    }
  }
  subscribersByCompany.clear()
}

/**
 * In-process pub/sub for committed company planning revisions. Subscriber tables stay module state
 * so every container-resolved instance shares one process-wide event hub. Subscribers receive only
 * the new integer revision number so they can trigger an authenticated planning refresh without
 * leaking any company data through the broadcast layer.
 */
export class PlanningEventsService {
  /**
   * Register a listener for committed revisions of `companyId`. Enforces per-user (evicting the
   * oldest stream for that user) and global subscriber caps. Returns an idempotent unsubscribe, or
   * `null` if the global subscriber cap has been reached.
   */
  subscribe(companyId: string, subscriber: PlanningRevisionSubscriber): (() => void) | null {
    const userStreams: Array<{ companyId: string; subscriber: PlanningRevisionSubscriber }> = []
    for (const [entryCompanyId, listeners] of subscribersByCompany.entries()) {
      for (const existing of listeners) {
        if (existing.userId === subscriber.userId) {
          userStreams.push({ companyId: entryCompanyId, subscriber: existing })
        }
      }
    }
    while (userStreams.length >= MAX_SUBSCRIBERS_PER_USER) {
      const oldest = userStreams.shift()
      if (!oldest) break
      closeSubscriber(oldest.companyId, oldest.subscriber)
    }
    if (totalSubscriberCount() >= MAX_TOTAL_SUBSCRIBERS) {
      return null
    }
    let listeners = subscribersByCompany.get(companyId)
    if (!listeners) {
      listeners = new Set()
      subscribersByCompany.set(companyId, listeners)
    }
    listeners.add(subscriber)
    return () => removeSubscriber(companyId, subscriber)
  }

  /** Broadcast a committed planning revision to all active subscribers for `companyId`. */
  publish(companyId: string, revision: number): void {
    publishPlanningRevision(companyId, revision)
  }

  /** Close every active subscriber stream cleanly (used during graceful shutdown). */
  closeAll(): void {
    for (const [companyId, listeners] of [...subscribersByCompany.entries()]) {
      for (const subscriber of [...listeners]) {
        closeSubscriber(companyId, subscriber)
      }
    }
    subscribersByCompany.clear()
  }

  /** Number of active subscribers for a company (useful in tests and diagnostics). */
  subscriberCount(companyId?: string): number {
    if (companyId !== undefined) return subscribersByCompany.get(companyId)?.size ?? 0
    return totalSubscriberCount()
  }
}
