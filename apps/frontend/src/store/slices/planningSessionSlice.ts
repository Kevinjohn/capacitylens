import { resetSchedulerView } from '@/store/storeConstants'
import { readCurrentWeekAnchor } from './schedulerSlice'
import { PlanningSaveCancelledError } from '@/data/planning/planningErrors'
import type { StateCreator } from 'zustand'
import { getMasqueradeToken } from '@/api/masqueradeToken'
import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import { createPlanningCache, createPlanningCacheState } from '@/data/planning/planningCache'
import type { PlanningCacheState, PlanningTransport } from '@/data/planning/planningCacheTypes'
import type { PlanningIntentRequest } from '@/data/planning/planningIntents'
import type { PlanningMutationSuccess } from '@/api/planningContracts'
import { isPlanningReadyForChange } from '@/data/planning/planningReadiness'
import {
  buildScheduleHistoryEntry,
  createScheduleHistory,
  EMPTY_SCHEDULE_HISTORY,
  refreshHistoryEntryAfterStep,
} from '@/data/planning/scheduleHistory'
import type { StoreRules } from '@/store/storeRules'
import type { StoreState } from '@/store/types'

type PlanningSessionSlice = Pick<
  StoreState,
  | 'planning'
  | 'scheduleHistory'
  | 'sendPlanningIntent'
  | 'refreshPlanning'
  | 'revalidatePlanning'
  | 'clearPlanning'
  | 'suspendPlanningIntents'
  | 'planningReadyForReplacement'
  | 'undoSchedule'
  | 'redoSchedule'
>

/** The shortest gap between two freshness checks of a ready planning view. */
export const PLANNING_REVALIDATION_INTERVAL_MS = 30_000

// Planning identity is page-local: sign-in and sign-out reload the page, and access changes
// within it arrive through the transport's access key.
const PAGE_IDENTITY = Symbol('page planning identity')

/** Publish only the active company's canonical snapshot; a new or cleared context publishes no rows. */
function publishPlanning(
  state: StoreState,
  next: Partial<PlanningCacheState>
): Partial<StoreState> {
  const planning = next.planning ?? state.planning
  if (!next.data) return { planning }
  if (planning.context === null) {
    return {
      data: createEmptyAppData(),
      planning,
      activeCompanyId: null,
      companySummaries: [],
      companySummariesComplete: false,
      companySummariesLoadState: 'idle',
      companySummariesRequestId: state.companySummariesRequestId + 1,
      companySummariesBootstrap: null,
    }
  }
  // A new context publishes nothing yet: its first canonical read replaces its scoped rows.
  if (state.planning.context?.companyId !== planning.context.companyId) {
    return { planning, data: createEmptyAppData() }
  }
  // The cache publishes only a read accepted for this company, so the rows need no filter.
  const companyId = planning.context.companyId
  const data = next.data
  const company = data.companies.find((row) => row.id === companyId)
  return {
    planning,
    data,
    ...(company && !state.data.companies.some((row) => row.id === companyId)
      ? { ui: resetSchedulerView(state.ui, readCurrentWeekAnchor(data, companyId, planning.today)) }
      : {}),
    ...(company
      ? {
          companySummaries: state.companySummaries.map((summary) =>
            summary.id === companyId ? { ...summary, name: company.name } : summary
          ),
        }
      : {}),
  }
}

/**
 * The planning session: the cache, context changes, refresh and reconciliation, intent
 * suspension, replacement readiness, undo/redo and the one write path every entity uses.
 */
export function createPlanningSessionSlice(
  isBlockedByViewer: StoreRules['isBlockedByViewer'],
  transport: PlanningTransport
): StateCreator<StoreState, [], [], PlanningSessionSlice> {
  return (set, get) => {
    const cache = createPlanningCache({
      getState: () => ({ data: get().data, planning: get().planning }),
      setState: (update) =>
        set((state) =>
          publishPlanning(state, update({ data: state.data, planning: state.planning }))
        ),
      transport,
      onAuthLoss: () => clearPrivatePlanning(true),
      onRemoteRevisionAdvance: () => {
        set({ scheduleHistory: history.clear() })
      },
      readMasqueradeToken: getMasqueradeToken,
    })
    const history = createScheduleHistory()
    let steppingHistory = false
    let tokenEpoch = 0
    let contextCompanyId: string | null = null
    const intentLocks = new Set<symbol>()
    let activeRead: { companyId: string; promise: Promise<boolean> } | null = null
    // When the current context's last freshness check started; null before its first.
    let lastRevalidation: number | null = null
    const syncContext = (companyId: string | null) => {
      const current = get().planning.context
      if (contextCompanyId === companyId && current?.companyId === (companyId ?? undefined)) return
      contextCompanyId = companyId
      tokenEpoch += 1
      intentLocks.clear()
      activeRead = null
      lastRevalidation = null
      const cleared = history.clear()
      cache.setContext(companyId === null ? null : { identity: PAGE_IDENTITY, companyId })
      set({ scheduleHistory: cleared })
    }
    const clearPrivatePlanning = (authLost = false) => {
      syncContext(null)
      set((state) => ({
        data: createEmptyAppData(),
        scheduleHistory: history.clear(),
        activeCompanyId: null,
        companySummaries: [],
        companySummariesComplete: false,
        companySummariesLoadState: 'idle',
        companySummariesRequestId: state.companySummariesRequestId + 1,
        companySummariesBootstrap: null,
        ...(authLost ? { planningAuthLossVersion: state.planningAuthLossVersion + 1 } : {}),
      }))
    }
    const checkIntentsSuspended = () => {
      syncContext(get().activeCompanyId)
      return intentLocks.size > 0
    }
    const isReplacementReady = () => {
      const companyId = get().activeCompanyId
      const planning = get().planning
      return (
        companyId !== null &&
        intentLocks.size === 0 &&
        planning.context?.companyId === companyId &&
        planning.phase.kind === 'ready' &&
        isPlanningReadyForChange(planning)
      )
    }
    const send = async (
      intentRequest: PlanningIntentRequest
    ): Promise<PlanningMutationSuccess | undefined> => {
      if (isBlockedByViewer()) return
      if (checkIntentsSuspended()) {
        throw new Error('Planning intents are suspended while company data changes.')
      }
      let beforeData = get().data
      const epochBefore = tokenEpoch
      const receipt = await cache.execute(
        cache.begin(),
        intentRequest.intent,
        intentRequest.expectedUpdatedAt,
        () => {
          beforeData = get().data
        }
      )
      if (!receipt) throw new PlanningSaveCancelledError()
      if (epochBefore === tokenEpoch) {
        const built = buildScheduleHistoryEntry(
          intentRequest.intent,
          beforeData,
          get().data,
          receipt
        )
        if (built) set({ scheduleHistory: history.record(built.entry, built.idRemaps) })
      }
      return receipt
    }

    const stepScheduleHistory = async (direction: 'undo' | 'redo'): Promise<boolean> => {
      if (
        steppingHistory ||
        isBlockedByViewer() ||
        checkIntentsSuspended() ||
        get().planning.phase.kind !== 'ready'
      ) {
        return false
      }
      const entry = history.peek(direction)
      if (!entry) return false
      steppingHistory = true
      const steps = direction === 'undo' ? entry.undo : entry.redo
      const epochBefore = tokenEpoch
      let updatedEntry = entry
      const receipts: PlanningMutationSuccess[] = []
      try {
        for (const step of steps) {
          let beforeData = get().data
          const receipt = await cache.execute(
            cache.begin(),
            step.intent,
            step.expectedUpdatedAt,
            () => {
              beforeData = get().data
            }
          )
          if (!receipt || epochBefore !== tokenEpoch) return false
          receipts.push(receipt)
          if (
            direction === 'redo' &&
            (step.intent.operation === 'allocation.createGroup' ||
              step.intent.operation === 'timeOff.repeat')
          ) {
            updatedEntry =
              buildScheduleHistoryEntry(step.intent, beforeData, get().data, receipt)?.entry ??
              updatedEntry
          }
        }
        if (epochBefore !== tokenEpoch) return false
        updatedEntry = refreshHistoryEntryAfterStep(updatedEntry, direction, receipts)
        set({ scheduleHistory: history.commitStep(direction, updatedEntry) })
        return true
      } catch (error) {
        // If a multi-step undo/redo fails partway through (or conflicts), clear the stack so a
        // retry never wedges on partially recreated rows.
        if (epochBefore === tokenEpoch && (receipts.length > 0 || steps.length > 1)) {
          set({ scheduleHistory: history.clear() })
        }
        throw error
      } finally {
        steppingHistory = false
      }
    }

    const refreshPlanning: StoreState['refreshPlanning'] = (options) => {
      const companyId = get().activeCompanyId
      if (companyId === null) {
        syncContext(null)
        return Promise.resolve(false)
      }
      syncContext(companyId)
      if (!options?.fresh && activeRead?.companyId === companyId) return activeRead.promise
      const promise = cache
        .refresh({ quiet: options?.quiet === true })
        .then(
          (accepted) =>
            accepted && get().activeCompanyId === companyId && contextCompanyId === companyId
        )
      activeRead = { companyId, promise }
      void promise.finally(() => {
        if (activeRead?.promise === promise) activeRead = null
      })
      return promise
    }

    return {
      planning: createPlanningCacheState().planning,
      scheduleHistory: EMPTY_SCHEDULE_HISTORY,
      sendPlanningIntent: send,
      refreshPlanning,
      // A ready view only checks its revision, quietly and not more often than the interval; the
      // server then leaves the rows out unless another change was committed. A failed read, or a
      // committed write whose read failed, is retried as before, so the read error clears and
      // editing resumes once the server answers again.
      revalidatePlanning: () => {
        const { phase } = get().planning
        if (phase.kind === 'failed' || (phase.kind === 'writing' && phase.readError !== null)) {
          return refreshPlanning()
        }
        const now = Date.now()
        if (
          phase.kind !== 'ready' ||
          (lastRevalidation !== null && now - lastRevalidation < PLANNING_REVALIDATION_INTERVAL_MS)
        ) {
          return Promise.resolve(false)
        }
        lastRevalidation = now
        return refreshPlanning({ quiet: true })
      },
      clearPlanning: () => clearPrivatePlanning(),
      suspendPlanningIntents: () => {
        const companyId = get().activeCompanyId
        syncContext(companyId)
        const planning = get().planning
        if (
          companyId === null ||
          planning.context?.companyId !== companyId ||
          planning.phase.kind === 'writing' ||
          intentLocks.size > 0
        ) {
          return null
        }
        const epoch = tokenEpoch
        const token = Symbol('planning suspension')
        intentLocks.add(token)
        return () => {
          if (epoch === tokenEpoch) intentLocks.delete(token)
        }
      },
      planningReadyForReplacement: () => isReplacementReady(),
      undoSchedule: () => stepScheduleHistory('undo'),
      redoSchedule: () => stepScheduleHistory('redo'),
    }
  }
}
