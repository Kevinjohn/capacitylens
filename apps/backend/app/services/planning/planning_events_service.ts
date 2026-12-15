/** Listener notified when a company's planning revision commits. */
export interface PlanningRevisionSubscriber {
  onRevision(revision: number): void
  close(): void
}

const subscribersByCompany = new Map<string, Set<PlanningRevisionSubscriber>>()

/** Broadcast a committed planning revision to all active subscribers for `companyId`. */
export function publishPlanningRevision(companyId: string, revision: number): void {
  const listeners = subscribersByCompany.get(companyId)
  if (!listeners || listeners.size === 0) return
  for (const subscriber of [...listeners]) {
    try {
      subscriber.onRevision(revision)
    } catch {
      // A broken stream cleans itself up via its close handler; never break other listeners.
    }
  }
}

/**
 * In-process pub/sub for committed company planning revisions. Subscriber tables stay module state
 * so every container-resolved instance shares one process-wide event hub. Subscribers receive only
 * the new integer revision number so they can trigger an authenticated planning refresh without
 * leaking any company data through the broadcast layer.
 */
export class PlanningEventsService {
  /** Register a listener for committed revisions of `companyId`. Returns an idempotent unsubscribe. */
  subscribe(companyId: string, subscriber: PlanningRevisionSubscriber): () => void {
    let listeners = subscribersByCompany.get(companyId)
    if (!listeners) {
      listeners = new Set()
      subscribersByCompany.set(companyId, listeners)
    }
    listeners.add(subscriber)
    return () => {
      const current = subscribersByCompany.get(companyId)
      if (!current) return
      current.delete(subscriber)
      if (current.size === 0) subscribersByCompany.delete(companyId)
    }
  }

  /** Broadcast a committed planning revision to all active subscribers for `companyId`. */
  publish(companyId: string, revision: number): void {
    publishPlanningRevision(companyId, revision)
  }

  /** Close every active subscriber stream cleanly (used during graceful shutdown). */
  closeAll(): void {
    for (const listeners of [...subscribersByCompany.values()]) {
      for (const subscriber of [...listeners]) {
        try {
          subscriber.close()
        } catch {
          // Ignore already-closed streams during shutdown.
        }
      }
    }
    subscribersByCompany.clear()
  }

  /** Number of active subscribers for a company (useful in tests and diagnostics). */
  subscriberCount(companyId?: string): number {
    if (companyId !== undefined) return subscribersByCompany.get(companyId)?.size ?? 0
    let total = 0
    for (const listeners of subscribersByCompany.values()) total += listeners.size
    return total
  }
}
