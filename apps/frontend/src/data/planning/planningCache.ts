import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import type { AppData } from '@capacitylens/shared/types/entities'
import { buildGettingStartedSteps } from '@capacitylens/shared/domain/gettingStarted'
import { resolveCalendarToday } from '@capacitylens/shared/lib/calendarToday'
import type { PlanningIntent, PlanningMutationSuccess } from '@/api/planningContracts'
import type {
  PlanningCacheState,
  PlanningCacheStore,
  PlanningSessionScope,
  PlanningCacheMetadata,
  PlanningCacheOptions,
  PlanningDraft,
  PlanningPendingMutation,
  PlanningPhase,
  PlanningSnapshot,
  PlanningWriteResult,
} from './planningCacheTypes'
import { buildAccessKey, canWritePlanning } from './planningAccess'
import { getErrorDetails, isStaleRevisionRefusal, PlanningCacheError } from './planningErrors'
import { isPlanningReadyForChange } from './planningReadiness'
import { isSnapshotForCompany, isValidReceipt, isValidSnapshot } from './planningReceipts'
import { applyReceiptChanges } from './planningReceiptChanges'

function cloneImmutable<T>(value: T): T {
  const cloned = structuredClone(value)
  const freeze = (item: unknown): void => {
    if (item === null || typeof item !== 'object' || Object.isFrozen(item)) return
    Object.freeze(item)
    for (const child of Object.values(item)) freeze(child)
  }
  freeze(cloned)
  return cloned
}

type AttemptRequest = {
  kind: 'new'
  intent: PlanningIntent
  expectedUpdatedAt?: string
}

/** The last write a new or accepted read still reports: a refusal ends when the next read starts. */
function keptLastWrite(phase: PlanningPhase): PlanningWriteResult | null {
  if (phase.kind === 'idle' || phase.kind === 'writing') return null
  return phase.lastWrite?.kind === 'refused' ? null : phase.lastWrite
}

const initialMetadata = (context: PlanningSessionScope | null = null): PlanningCacheMetadata => ({
  context,
  access: null,
  revision: null,
  today: null,
  gettingStarted: null,
  orientationDismissed: null,
  exampleDataAvailable: null,
  phase: context ? { kind: 'loading', lastWrite: null } : { kind: 'idle' },
})

function hasUserContent(data: AppData): boolean {
  return (
    data.resources.length > 0 ||
    data.clients.some((client) => client.builtin !== true) ||
    data.projects.length > 0 ||
    data.allocations.length > 0
  )
}

/** Creates the single non-persisted Zustand value used by the planning cache. */
export function createPlanningCacheState(data: AppData = createEmptyAppData()): PlanningCacheState {
  return { data, planning: initialMetadata() }
}

function extractIntentTargetId(intent: PlanningIntent): string | null {
  switch (intent.operation) {
    case 'allocation.update':
    case 'allocation.reassign':
    case 'allocation.delete':
    case 'resource.update':
    case 'resource.archive':
    case 'resource.restore':
    case 'timeOff.update':
    case 'timeOff.delete':
    case 'closure.update':
    case 'closure.delete':
      return intent.id
    case 'catalogue.update':
    case 'catalogue.archive':
    case 'catalogue.restore':
    case 'catalogue.delete':
      return intent.entity.id
    case 'allocation.create':
    case 'allocation.createGroup':
    case 'allocation.deleteGroup':
    case 'allocation.duplicate':
    case 'catalogue.create':
    case 'closure.create':
    case 'resource.create':
    case 'settings.update':
    case 'timeOff.create':
    case 'timeOff.deleteGroup':
    case 'timeOff.repeat':
      return null
  }
}

function findRowUpdatedAt(data: AppData, entity: keyof AppData, id: string): string | undefined {
  const rows = data[entity] as ReadonlyArray<{ id: string; updatedAt?: string }>
  return rows.find((row) => row.id === id)?.updatedAt
}

function isSameContext(
  left: PlanningSessionScope | null,
  right: PlanningSessionScope | null
): boolean {
  return (
    left === right ||
    (!!left &&
      !!right &&
      left.companyId === right.companyId &&
      Object.is(left.identity, right.identity) &&
      left.masqueradeToken === right.masqueradeToken)
  )
}

// Only an ended session loses scope. Every 403, membership loss included, is a refusal that
// keeps the readable rows and history.
function isScopeLoss(error: unknown): boolean {
  const details = getErrorDetails(error)
  return details.status === 401
}

/**
 * Owns one client's planning request ordering and canonical cache synchronization.
 */
export function createPlanningCache(options: PlanningCacheOptions) {
  const { transport } = options
  const store: PlanningCacheStore = { getState: options.getState, setState: options.setState }
  const createMutationId = options.createMutationId ?? (() => crypto.randomUUID())
  const withMasqueradeToken = (context: PlanningSessionScope): PlanningSessionScope =>
    context.masqueradeToken === undefined
      ? Object.freeze({ ...context, masqueradeToken: options.readMasqueradeToken() })
      : context
  let generation = 0
  let readSequence = 0
  // The newest read: a read it supersedes is aborted and resolves with its outcome.
  let latestRead: Promise<boolean> | null = null
  let readController: AbortController | null = null
  // When the held company `today` was read, so a write after the company's midnight reads it again.
  let todayReadAt: number | null = null
  type AttemptOwner = {
    pending: PlanningPendingMutation
    draft: PlanningDraft
    onStart?: () => void
  }
  let attempt: AttemptOwner | null = null
  type QueuedWrite = {
    owner: AttemptOwner
    resolve: (receipt: PlanningMutationSuccess | null) => void
    reject: (error: unknown) => void
  }
  const writeQueue: QueuedWrite[] = []

  const listQueuedPending = (): readonly PlanningPendingMutation[] =>
    writeQueue.map((entry) => entry.owner.pending)

  const buildWritingPhase = (
    write: PlanningPendingMutation,
    readError: unknown | null = null,
    queued: readonly PlanningPendingMutation[] = listQueuedPending()
  ): PlanningPhase => ({
    kind: 'writing',
    write,
    ...(queued.length > 0 ? { queued } : {}),
    readError,
  })

  const rejectQueued = (error: Error): void => {
    if (writeQueue.length === 0) return
    const pending = writeQueue.splice(0, writeQueue.length)
    for (const entry of pending) entry.reject(error)
    const { phase } = store.getState().planning
    if (phase.kind === 'writing' && phase.queued && phase.queued.length > 0) {
      store.setState((current) => ({
        planning: {
          ...current.planning,
          phase:
            current.planning.phase.kind === 'writing'
              ? buildWritingPhase(
                  current.planning.phase.write,
                  current.planning.phase.readError,
                  []
                )
              : current.planning.phase,
        },
      }))
    }
  }

  const chainQueuedExpectedUpdatedAt = (
    previousData: AppData,
    receipt: PlanningMutationSuccess
  ): void => {
    if (writeQueue.length === 0) return
    for (const upsert of receipt.changes.upserts) {
      const priorUpdatedAt = findRowUpdatedAt(previousData, upsert.entity, upsert.row.id)
      const nextUpdatedAt = upsert.row.updatedAt
      if (!priorUpdatedAt || !nextUpdatedAt || priorUpdatedAt === nextUpdatedAt) continue
      for (const entry of writeQueue) {
        const exec = entry.owner.pending.execution
        if (
          exec.expectedUpdatedAt === priorUpdatedAt &&
          extractIntentTargetId(exec.intent) === upsert.row.id
        ) {
          entry.owner.pending = {
            ...entry.owner.pending,
            execution: cloneImmutable({
              ...exec,
              expectedUpdatedAt: nextUpdatedAt,
            }),
          }
        }
      }
    }
  }

  const isAttemptOwner = (owner: AttemptOwner) => {
    const { phase } = store.getState().planning
    return (
      attempt === owner &&
      isCurrent(owner.draft.generation, owner.draft.context) &&
      phase.kind === 'writing' &&
      phase.write.execution.mutationId === owner.pending.execution.mutationId
    )
  }
  const controllers = new Set<AbortController>()

  const abortAll = () => {
    for (const controller of controllers) controller.abort()
    controllers.clear()
  }
  const requestController = () => {
    const controller = new AbortController()
    controllers.add(controller)
    return controller
  }
  const finishRequest = (controller: AbortController) => controllers.delete(controller)
  const isCurrent = (capturedGeneration: number, context: PlanningSessionScope) =>
    generation === capturedGeneration && isSameContext(store.getState().planning.context, context)
  /** Whether the company's calendar date is still the one it was when `today` was last read. */
  const isTodayCurrent = (state: PlanningCacheState): boolean => {
    if (todayReadAt === null) return false
    const company = state.data.companies.find((row) => row.id === state.planning.context?.companyId)
    // The server reads a company without a stored zone in Etc/GMT (company_today.ts).
    const timeZone = company?.timezone ?? 'Etc/GMT'
    return resolveCalendarToday(timeZone, todayReadAt).date === resolveCalendarToday(timeZone).date
  }

  function setContext(context: PlanningSessionScope | null): void {
    const frozenContext = context
      ? Object.freeze({
          identity: context.identity,
          companyId: context.companyId,
          ...(context.masqueradeToken === undefined
            ? {}
            : { masqueradeToken: context.masqueradeToken }),
        })
      : null
    if (isSameContext(store.getState().planning.context, frozenContext)) return
    generation += 1
    readSequence += 1
    attempt = null
    rejectQueued(
      new PlanningCacheError('Planning context changed before the change could be sent.')
    )
    abortAll()
    store.setState(() => ({
      data: createEmptyAppData(),
      planning: initialMetadata(frozenContext),
    }))
  }

  function loseScope(): void {
    setContext(null)
    options.onAuthLoss?.()
  }

  /** Accepts a read. Returns null for a reply without rows that the cache cannot stand on: its
   * revision is not the one held, or the reader's access changed. */
  function acceptRead(snapshot: PlanningSnapshot): boolean | null {
    const current = store.getState()
    const context = current.planning.context
    if (
      !context ||
      !isValidSnapshot(snapshot) ||
      !isSnapshotForCompany(snapshot, context.companyId)
    ) {
      throw new PlanningCacheError('The canonical planning read was invalid.')
    }
    const accessChanged =
      current.planning.access !== null &&
      buildAccessKey(snapshot.access) !== buildAccessKey(current.planning.access)
    if (
      snapshot.content === 'unchanged' &&
      (accessChanged || snapshot.revision !== current.planning.revision)
    ) {
      return null
    }
    const older =
      current.planning.revision !== null && snapshot.revision < current.planning.revision
    if (accessChanged) {
      generation += 1
      readSequence += 1
      attempt = null
      rejectQueued(
        new PlanningCacheError('Planning access changed before the change could be sent.')
      )
      abortAll()
      options.onRemoteRevisionAdvance?.()
      todayReadAt = older ? null : Date.now()
      store.setState(() => ({
        data: older || snapshot.content === 'unchanged' ? createEmptyAppData() : snapshot.data,
        planning: {
          ...initialMetadata(context),
          access: older ? null : snapshot.access,
          revision: older ? null : snapshot.revision,
          today: older ? null : snapshot.today,
          gettingStarted:
            older || snapshot.content === 'unchanged' ? null : (snapshot.gettingStarted ?? null),
          orientationDismissed: older ? null : (snapshot.orientationDismissed ?? null),
          exampleDataAvailable:
            older || snapshot.content === 'unchanged'
              ? null
              : (snapshot.exampleDataAvailable ?? null),
          phase: older
            ? {
                kind: 'failed',
                error: new PlanningCacheError(
                  'The access projection changed but its read was stale.'
                ),
                lastWrite: null,
              }
            : { kind: 'ready', lastWrite: null },
        },
      }))
      return !older
    }
    if (older) throw new PlanningCacheError('The canonical planning read was stale.')

    const commitment = attempt?.pending.commitment
    // The read that reaches an acknowledged write's revision finalizes it.
    const acknowledged: PlanningWriteResult | null =
      attempt && commitment && snapshot.revision >= commitment.revision
        ? {
            kind: 'acknowledged',
            mutationId: attempt.pending.execution.mutationId,
            revision: commitment.revision,
          }
        : null
    if (acknowledged) attempt = null
    const remoteRevisionAdvanced =
      current.planning.revision !== null &&
      ((acknowledged !== null &&
        commitment !== undefined &&
        snapshot.revision > commitment.revision) ||
        (!acknowledged && snapshot.revision > current.planning.revision))
    todayReadAt = Date.now()
    const phaseAfterRead = (phase: PlanningPhase): PlanningPhase => {
      if (acknowledged) return { kind: 'ready', lastWrite: acknowledged }
      // A write keeps waiting for its own read; this read's start already cleared any read error.
      if (phase.kind === 'writing') return phase
      return { kind: 'ready', lastWrite: keptLastWrite(phase) }
    }
    store.setState((state) => ({
      // An unchanged read keeps the cached rows and their identities.
      ...(snapshot.content === 'unchanged' ? {} : { data: snapshot.data }),
      planning: {
        ...state.planning,
        access: snapshot.access,
        revision: snapshot.revision,
        today: snapshot.today,
        phase: phaseAfterRead(state.planning.phase),
        ...(snapshot.content !== 'unchanged' && snapshot.gettingStarted !== undefined
          ? { gettingStarted: snapshot.gettingStarted }
          : snapshot.content === 'unchanged' &&
              typeof snapshot.gettingStartedDismissed === 'boolean' &&
              state.planning.gettingStarted &&
              state.planning.gettingStarted.dismissed !== snapshot.gettingStartedDismissed
            ? {
                gettingStarted: {
                  ...state.planning.gettingStarted,
                  dismissed: snapshot.gettingStartedDismissed,
                },
              }
            : {}),
        ...(snapshot.orientationDismissed !== undefined
          ? { orientationDismissed: snapshot.orientationDismissed }
          : {}),
        ...(snapshot.content !== 'unchanged' && snapshot.exampleDataAvailable !== undefined
          ? { exampleDataAvailable: snapshot.exampleDataAvailable }
          : {}),
      },
    }))
    if (remoteRevisionAdvanced) options.onRemoteRevisionAdvance?.()
    if (acknowledged && attempt === null && writeQueue.length > 0) {
      drainWriteQueue()
    }
    return true
  }

  /**
   * Reads the canonical snapshot. A quiet read from a settled state, such as the freshness check
   * when the tab becomes visible, leaves a ready phase alone so writes stay allowed meanwhile. Any
   * other read shows as loading, except while a write is pending, when the phase stays writing.
   * A newer read aborts this one, and this one then resolves with the newer read's outcome.
   * A read names the revision the cache holds, unless `full` asks for the complete data.
   */
  function refresh(readOptions: { quiet?: boolean; full?: boolean } = {}): Promise<boolean> {
    const read = readSnapshot(readOptions)
    latestRead = read
    return read
  }

  async function readSnapshot({
    quiet = false,
    full = false,
  }: {
    quiet?: boolean
    full?: boolean
  }): Promise<boolean> {
    const { context, revision } = store.getState().planning
    if (!context) return false
    const capturedGeneration = generation
    const sequence = ++readSequence
    readController?.abort()
    const controller = requestController()
    readController = controller
    if (!quiet || store.getState().planning.phase.kind !== 'ready') {
      store.setState((state) => {
        const { phase } = state.planning
        return {
          planning: {
            ...state.planning,
            phase:
              phase.kind === 'writing'
                ? { ...phase, readError: null }
                : { kind: 'loading', lastWrite: keptLastWrite(phase) },
          },
        }
      })
    }
    try {
      const snapshot = await transport.read(withMasqueradeToken(context), controller.signal, {
        ...(full || revision === null ? {} : { ifRevision: revision }),
      })
      if (!isCurrent(capturedGeneration, context)) return false
      if (sequence !== readSequence) return await (latestRead ?? false)
      // Rows the cache cannot stand on are never guessed at: read the complete data once.
      return acceptRead(snapshot) ?? (await refresh({ quiet, full: true }))
    } catch (error) {
      if (!isCurrent(capturedGeneration, context)) return false
      if (sequence !== readSequence) return await (latestRead ?? false)
      if (controller.signal.aborted) return false
      if (isScopeLoss(error)) {
        loseScope()
        return false
      }
      store.setState((state) => {
        const { phase } = state.planning
        return {
          planning: {
            ...state.planning,
            phase:
              phase.kind === 'writing'
                ? { ...phase, readError: error }
                : { kind: 'failed', error, lastWrite: keptLastWrite(phase) },
          },
        }
      })
      if (store.getState().planning.phase.kind === 'writing') {
        rejectQueued(new PlanningCacheError('Planning is not ready for a new change.'))
      }
      return false
    } finally {
      finishRequest(controller)
      if (readController === controller) readController = null
    }
  }

  function begin(): PlanningDraft {
    const state = store.getState()
    const context = state.planning.context
    const baseRevision = state.planning.revision
    if (!canWritePlanning(state.planning.access)) {
      throw new PlanningCacheError(
        'This planning view is read-only.',
        'E_AUTHORIZATION_DENIED',
        403
      )
    }
    if (!context || baseRevision === null || !isPlanningReadyForChange(state.planning)) {
      throw new PlanningCacheError('Planning is not ready for a new change.')
    }
    const immutableContext = context
    const requestContext = Object.freeze({
      ...immutableContext,
      masqueradeToken: options.readMasqueradeToken(),
    })
    return Object.freeze({
      baseRevision,
      context: immutableContext,
      requestContext,
      generation,
    })
  }

  function acknowledge(owner: AttemptOwner, revision: number): void {
    if (!isAttemptOwner(owner)) return
    owner.pending = { ...owner.pending, commitment: { revision } }
    store.setState((state) => ({
      planning: {
        ...state.planning,
        phase: buildWritingPhase(owner.pending, null),
      },
    }))
  }

  function assertCanPerform(draft: PlanningDraft): void {
    const state = store.getState()
    if (!isCurrent(draft.generation, draft.context) || state.planning.revision === null) {
      throw new PlanningCacheError('Planning context changed before the change could be sent.')
    }
    if (!isPlanningReadyForChange(state.planning)) {
      throw new PlanningCacheError('Planning is not ready for a new change.')
    }
  }

  function createAttemptOwner(
    draft: PlanningDraft,
    request: AttemptRequest,
    onStart?: () => void
  ): AttemptOwner {
    const pending: PlanningPendingMutation = {
      kind: 'new',
      execution: cloneImmutable({
        mutationId: createMutationId(),
        baseRevision: draft.baseRevision,
        intent: request.intent,
        ...(request.expectedUpdatedAt === undefined
          ? {}
          : { expectedUpdatedAt: request.expectedUpdatedAt }),
      }),
    }
    return onStart ? { pending, draft, onStart } : { pending, draft }
  }

  function beginAttempt(owner: AttemptOwner): void {
    owner.onStart?.()
    attempt = owner
    store.setState((current) => ({
      planning: {
        ...current.planning,
        phase: buildWritingPhase(owner.pending, null),
      },
    }))
  }

  async function acceptReceipt(
    owner: AttemptOwner,
    receipt: PlanningMutationSuccess
  ): Promise<PlanningMutationSuccess | null> {
    const { pending, draft } = owner
    if (!isAttemptOwner(owner)) {
      throw new PlanningCacheError('Planning context changed while the request was pending.')
    }
    if (!isValidReceipt(receipt, pending.execution)) {
      await settleUnconfirmed(owner)
      throw new PlanningCacheError(
        'The server receipt was invalid; commitment is unknown.',
        undefined,
        undefined,
        true
      )
    }
    const previousState = store.getState()
    const previousRevision = previousState.planning.revision
    const nonContiguousCommit = previousRevision !== null && receipt.revision > previousRevision + 1
    chainQueuedExpectedUpdatedAt(previousState.data, receipt)
    // A contiguous receipt finalizes the write without an extra read, unless the server's `today`,
    // which only reads report, may have moved: company settings changed (their timezone) or the
    // company's date passed midnight since the last read. Abort any in-flight read so it cannot
    // land after the revision advances.
    const updatesCompany = receipt.changes.upserts.some((upsert) => upsert.entity === 'companies')
    if (
      isCurrent(draft.generation, draft.context) &&
      previousRevision === receipt.revision - 1 &&
      !updatesCompany &&
      isTodayCurrent(previousState)
    ) {
      readSequence += 1
      latestRead = null
      readController?.abort()
      readController = null
      attempt = null
      const nextQueued = writeQueue[0]
      store.setState((state) => {
        const nextData = applyReceiptChanges(state.data, receipt.changes)
        return {
          data: nextData,
          planning: {
            ...state.planning,
            revision: receipt.revision,
            phase: nextQueued
              ? buildWritingPhase(nextQueued.owner.pending, null, listQueuedPending().slice(1))
              : {
                  kind: 'ready',
                  lastWrite: {
                    kind: 'acknowledged',
                    mutationId: pending.execution.mutationId,
                    revision: receipt.revision,
                  },
                },
            ...(state.planning.gettingStarted
              ? {
                  gettingStarted: {
                    ...state.planning.gettingStarted,
                    steps: buildGettingStartedSteps(nextData),
                  },
                }
              : {}),
            ...(state.planning.exampleDataAvailable === true && hasUserContent(nextData)
              ? { exampleDataAvailable: false }
              : {}),
          },
        }
      })
      return receipt
    }
    acknowledge(owner, receipt.revision)
    // The receipt's rows apply only on top of the revision it was written against; otherwise the
    // read below differs in revision and returns the full data (picking up concurrent edits).
    if (
      isCurrent(draft.generation, draft.context) &&
      store.getState().planning.revision === receipt.revision - 1
    ) {
      store.setState((state) => {
        const nextData = applyReceiptChanges(state.data, receipt.changes)
        return {
          data: nextData,
          planning: {
            ...state.planning,
            revision: receipt.revision,
            ...(state.planning.gettingStarted
              ? {
                  gettingStarted: {
                    ...state.planning.gettingStarted,
                    steps: buildGettingStartedSteps(nextData),
                  },
                }
              : {}),
            ...(state.planning.exampleDataAvailable === true && hasUserContent(nextData)
              ? { exampleDataAvailable: false }
              : {}),
          },
        }
      })
    }
    if (nonContiguousCommit) options.onRemoteRevisionAdvance?.()
    // Fall back to a read when the receipt landed on a non-contiguous revision or needs fresh `today`.
    await refresh()
    return isCurrent(draft.generation, draft.context) ? receipt : null
  }

  function markRefused(owner: AttemptOwner, error: unknown, code: string | undefined): void {
    attempt = null
    store.setState((current) => ({
      planning: {
        ...current.planning,
        phase: {
          kind: 'ready',
          lastWrite: {
            kind: 'refused',
            mutationId: owner.pending.execution.mutationId,
            ...(code ? { code } : {}),
            error,
          },
        },
      },
    }))
  }

  /**
   * A write whose reply was lost may or may not have committed. Show the server's state and keep
   * an `unconfirmed` last write so the person checks their change; never resend it.
   */
  async function settleUnconfirmed(owner: AttemptOwner): Promise<void> {
    attempt = null
    rejectQueued(
      new PlanningCacheError(
        'A previous schedule change could not be confirmed.',
        undefined,
        undefined,
        true
      )
    )
    store.setState((current) => ({
      planning: {
        ...current.planning,
        phase: {
          kind: 'loading',
          lastWrite: { kind: 'unconfirmed', mutationId: owner.pending.execution.mutationId },
        },
      },
    }))
    await refresh()
  }

  /** Records a failed send in planning state and rethrows it as a cache error. */
  async function settleFailure(owner: AttemptOwner, error: unknown): Promise<never> {
    const details = getErrorDetails(error)
    if (error instanceof PlanningCacheError && error.uncertain) throw error
    if (isScopeLoss(error)) {
      if (isAttemptOwner(owner)) loseScope()
      throw new PlanningCacheError(details.message, details.code, details.status)
    }
    if (details.code === 'E_MUTATION_ID_REUSED') {
      if (isAttemptOwner(owner)) await settleUnconfirmed(owner)
      throw new PlanningCacheError(details.message, details.code, details.status, true)
    }
    if (isStaleRevisionRefusal(details)) {
      const conflictError = new PlanningCacheError(
        details.message,
        details.code ?? 'E_STALE_REVISION',
        details.status
      )
      if (isAttemptOwner(owner)) {
        markRefused(owner, error, details.code ?? 'E_STALE_REVISION')
        rejectQueued(conflictError)
        await refresh()
      }
      throw conflictError
    }
    if (
      details.status !== 408 &&
      (details.code === 'E_AUTHORIZATION_DENIED' ||
        details.code === 'E_NO_CHANGE' ||
        (details.status !== undefined && details.status < 500))
    ) {
      if (isAttemptOwner(owner)) {
        markRefused(owner, error, details.code)
      }
      throw new PlanningCacheError(details.message, details.code, details.status)
    }
    if (isAttemptOwner(owner)) await settleUnconfirmed(owner)
    throw new PlanningCacheError(details.message, details.code, details.status, true)
  }

  function drainWriteQueue(): void {
    if (attempt !== null || writeQueue.length === 0) return
    const next = writeQueue[0]
    if (!next) return
    const { planning } = store.getState()
    if (!isCurrent(next.owner.draft.generation, next.owner.draft.context)) {
      rejectQueued(
        new PlanningCacheError('Planning context changed before the change could be sent.')
      )
      return
    }
    if (
      planning.revision === null ||
      (planning.phase.kind !== 'ready' &&
        !(planning.phase.kind === 'writing' && planning.phase.readError === null))
    ) {
      rejectQueued(new PlanningCacheError('Planning is not ready for a new change.'))
      return
    }
    writeQueue.shift()
    next.owner.pending = {
      ...next.owner.pending,
      execution: cloneImmutable({
        ...next.owner.pending.execution,
        baseRevision: planning.revision,
      }),
    }
    void runAttempt(next.owner).then(next.resolve, next.reject)
  }

  async function runAttempt(owner: AttemptOwner): Promise<PlanningMutationSuccess | null> {
    beginAttempt(owner)
    const controller = requestController()
    try {
      const receipt = await transport.execute(
        owner.draft.requestContext,
        owner.pending.execution,
        controller.signal
      )
      return await acceptReceipt(owner, receipt)
    } catch (error) {
      return await settleFailure(owner, error)
    } finally {
      finishRequest(controller)
      if (attempt === null) {
        drainWriteQueue()
      } else {
        // The active write left an unresolved readError; fail queued writes so none hang.
        const { phase } = store.getState().planning
        if (phase.kind === 'writing' && phase.readError !== null) {
          rejectQueued(new PlanningCacheError('Planning is not ready for a new change.'))
        }
      }
    }
  }

  async function perform(
    draft: PlanningDraft,
    request: AttemptRequest,
    onStart?: () => void
  ): Promise<PlanningMutationSuccess | null> {
    assertCanPerform(draft)
    const owner = createAttemptOwner(draft, request, onStart)
    const activeAttempt = attempt
    if (activeAttempt !== null) {
      return new Promise<PlanningMutationSuccess | null>((resolve, reject) => {
        writeQueue.push({ owner, resolve, reject })
        store.setState((current) => ({
          planning: {
            ...current.planning,
            phase: buildWritingPhase(activeAttempt.pending, null),
          },
        }))
      })
    }
    return runAttempt(owner)
  }

  /** Returns no receipt after context invalidation. An edit form passes its row's opening `updatedAt`. */
  async function execute(
    draft: PlanningDraft,
    intent: PlanningIntent,
    expectedUpdatedAt?: string,
    onStart?: () => void
  ): Promise<PlanningMutationSuccess | null> {
    return perform(
      draft,
      {
        kind: 'new',
        intent: cloneImmutable(intent),
        ...(expectedUpdatedAt === undefined ? {} : { expectedUpdatedAt }),
      },
      onStart
    )
  }

  return {
    setContext,
    refresh,
    begin,
    execute,
  }
}
