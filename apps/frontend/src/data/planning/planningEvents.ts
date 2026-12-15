import { useStore } from '@/store/useStore'

function parseRevisionPayload(raw: string): number | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'revision' in parsed &&
      typeof parsed.revision === 'number' &&
      Number.isSafeInteger(parsed.revision) &&
      parsed.revision >= 0
    ) {
      return parsed.revision
    }
  } catch {
    return null
  }
  return null
}

/**
 * Subscribes to the active company's lightweight SSE revision stream so edits from teammates land
 * immediately instead of waiting for the periodic revalidation poll.
 *
 * Retains the highest seen revision while the client is busy (`loading` or `writing`) and triggers
 * a fresh quiet catch-up refresh as soon as planning returns to `ready` behind that revision.
 *
 * Skips SSE during View as member (`EventSource` cannot send custom `X-Masquerade-Context` headers,
 * so the periodic revalidation poll remains the fallback there) and when `EventSource` is absent.
 */
export function subscribePlanningEvents(): () => void {
  let activeCompanyId: string | null = null
  let source: EventSource | null = null
  let highestSeenRevision: number | null = null
  let lastTriggeredForRevision: number | null = null

  const close = () => {
    if (source) {
      source.close()
      source = null
    }
    activeCompanyId = null
    highestSeenRevision = null
    lastTriggeredForRevision = null
  }

  const maybeCatchUp = () => {
    if (activeCompanyId === null || highestSeenRevision === null) return
    const current = useStore.getState()
    if (current.activeCompanyId !== activeCompanyId) return
    if (current.planning.phase.kind !== 'ready') return
    if (current.planning.revision === null) return
    if (highestSeenRevision <= current.planning.revision) {
      lastTriggeredForRevision = null
      return
    }
    if (lastTriggeredForRevision === highestSeenRevision) return
    lastTriggeredForRevision = highestSeenRevision
    void current.refreshPlanning({ quiet: true, fresh: true })
  }

  const sync = () => {
    const state = useStore.getState()
    const targetCompanyId =
      typeof EventSource !== 'undefined' &&
      state.activeCompanyId !== null &&
      state.planning.context?.companyId === state.activeCompanyId &&
      state.masquerade.kind === 'inactive'
        ? state.activeCompanyId
        : null

    if (targetCompanyId === activeCompanyId) {
      maybeCatchUp()
      return
    }
    close()
    if (targetCompanyId === null) return

    activeCompanyId = targetCompanyId
    const nextSource = new EventSource(
      `/api/v1/companies/${encodeURIComponent(targetCompanyId)}/planning/events`,
      { withCredentials: true }
    )
    nextSource.addEventListener('revision', (event) => {
      if (source !== nextSource || !(event instanceof MessageEvent)) return
      if (typeof event.data !== 'string') return
      const incomingRevision = parseRevisionPayload(event.data)
      if (incomingRevision === null) return
      if (highestSeenRevision === null || incomingRevision > highestSeenRevision) {
        highestSeenRevision = incomingRevision
      }
      maybeCatchUp()
    })
    source = nextSource
  }

  sync()
  const unsubscribe = useStore.subscribe(sync)
  return () => {
    unsubscribe()
    close()
  }
}
