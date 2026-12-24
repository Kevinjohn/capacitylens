import { createEmptyAppData } from '@capacitylens/shared/types/entities'
import type { AppData } from '@capacitylens/shared/types/entities'
import { buildGettingStartedSteps } from '@capacitylens/shared/domain/gettingStarted'
import { resolveCalendarToday } from '@capacitylens/shared/lib/calendarToday'
import type { PlanningIntent, PlanningMutationSuccess } from '@/api/planningContracts'
import type {
  PlanningCacheMetadata,
  PlanningCacheOptions,
  PlanningCacheState,
  PlanningDraft,
  PlanningPendingMutation,
  PlanningPhase,
  PlanningSessionScope,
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

const hasUserContent = (data: AppData): boolean =>
  data.resources.length > 0 ||
  data.clients.some((client) => client.builtin !== true) ||
  data.projects.length > 0 ||
  data.allocations.length > 0

/** Creates the single non-persisted Zustand value used by the planning cache. */
export function createPlanningCacheState(data: AppData = createEmptyAppData()): PlanningCacheState {
  return { data, planning: initialMetadata() }
}

function extractIntentTargetId(intent: PlanningIntent): string | null {
  if ('id' in intent && typeof intent.id === 'string') return intent.id
  if ('entity' in intent && 'id' in intent.entity) return intent.entity.id
  return null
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

function applyReceiptToState(
  state: PlanningCacheState,
  receipt: PlanningMutationSuccess,
  nextPhase?: PlanningPhase
): Partial<PlanningCacheState> {
  const nextData = applyReceiptChanges(state.data, receipt.changes)
  return {
    data: nextData,
    planning: {
      ...state.planning,
      revision: receipt.revision,
      ...(nextPhase ? { phase: nextPhase } : {}),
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
}

/** Owns planning read/write ordering, per-row concurrency chaining, and sequential write queueing. */
export function createPlanningCache(options: PlanningCacheOptions) {
  const { transport } = options
  const store = { getState: options.getState, setState: options.setState }
  const createMutationId = options.createMutationId ?? (() => crypto.randomUUID())
  const withMasqueradeToken = (context: PlanningSessionScope): PlanningSessionScope =>
    context.masqueradeToken === undefined
      ? Object.freeze({ ...context, masqueradeToken: options.readMasqueradeToken() })
      : context

  let generation = 0
  let readSequence = 0
  let latestRead: Promise<boolean> | null = null
  let readController: AbortController | null = null
  let todayReadAt: number | null = null
  const controllers = new Set<AbortController>()

  type AttemptOwner = {
    pending: PlanningPendingMutation
    draft: PlanningDraft
    onStart?: () => void
  }
  type QueuedWrite = {
    owner: AttemptOwner
    resolve: (receipt: PlanningMutationSuccess | null) => void
    reject: (error: unknown) => void
  }
  let attempt: AttemptOwner | null = null
  const writeQueue: QueuedWrite[] = []
  // Every company timestamp this person's own settings saves replaced, mapped to their latest save.
  const ownSettingsSaves = new Map<string, string>()

  /** Moves a settings edit past this person's own later saves, so only someone else's refuses it. */
  const followOwnSettingsSaves = (owner: AttemptOwner): void => {
    const { execution } = owner.pending
    if (execution.intent.operation !== 'settings.update' || !execution.expectedUpdatedAt) return
    const latest = ownSettingsSaves.get(execution.expectedUpdatedAt)
    if (latest === undefined) return
    owner.pending = {
      ...owner.pending,
      execution: cloneImmutable({ ...execution, expectedUpdatedAt: latest }),
    }
  }

  const recordOwnSettingsSave = (owner: AttemptOwner, receipt: PlanningMutationSuccess): void => {
    const { intent, expectedUpdatedAt } = owner.pending.execution
    if (intent.operation !== 'settings.update' || !expectedUpdatedAt) return
    const saved = receipt.changes.upserts.find(({ entity }) => entity === 'companies')?.row
    if (!saved?.updatedAt) return
    for (const [replaced, latest] of ownSettingsSaves) {
      if (latest === expectedUpdatedAt) ownSettingsSaves.set(replaced, saved.updatedAt)
    }
    ownSettingsSaves.set(expectedUpdatedAt, saved.updatedAt)
  }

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

  const isCurrent = (capturedGeneration: number, context: PlanningSessionScope) =>
    generation === capturedGeneration && isSameContext(store.getState().planning.context, context)

  const isAttemptOwner = (owner: AttemptOwner) => {
    const { phase } = store.getState().planning
    return (
      attempt === owner &&
      isCurrent(owner.draft.generation, owner.draft.context) &&
      phase.kind === 'writing' &&
      phase.write.execution.mutationId === owner.pending.execution.mutationId
    )
  }

  const abortAll = () => {
    for (const controller of controllers) controller.abort()
    controllers.clear()
  }

  const requestController = () => {
    const controller = new AbortController()
    controllers.add(controller)
    return controller
  }

  const rejectQueued = (error: Error): void => {
    if (writeQueue.length === 0) return
    for (const entry of writeQueue.splice(0, writeQueue.length)) entry.reject(error)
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
        const named =
          'expectedUpdatedAts' in exec.intent ? exec.intent.expectedUpdatedAts : undefined
        if (named?.[upsert.row.id] === priorUpdatedAt) {
          entry.owner.pending = {
            ...entry.owner.pending,
            execution: cloneImmutable({
              ...exec,
              intent: {
                ...exec.intent,
                expectedUpdatedAts: { ...named, [upsert.row.id]: nextUpdatedAt },
              },
            }),
          }
        }
        if (
          exec.expectedUpdatedAt === priorUpdatedAt &&
          extractIntentTargetId(exec.intent) === upsert.row.id
        ) {
          entry.owner.pending = {
            ...entry.owner.pending,
            execution: cloneImmutable({ ...exec, expectedUpdatedAt: nextUpdatedAt }),
          }
        }
      }
    }
  }

  const isTodayCurrent = (state: PlanningCacheState): boolean => {
    if (todayReadAt === null) return false
    const company = state.data.companies.find((row) => row.id === state.planning.context?.companyId)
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
    ownSettingsSaves.clear()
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

  function acceptAccessChangeRead(
    context: PlanningSessionScope,
    snapshot: PlanningSnapshot,
    older: boolean
  ): boolean {
    generation += 1
    readSequence += 1
    attempt = null
    rejectQueued(new PlanningCacheError('Planning access changed before the change could be sent.'))
    abortAll()
    options.onRemoteRevisionAdvance?.()
    todayReadAt = older ? null : Date.now()
    const full = !older && snapshot.content !== 'unchanged'
    store.setState(() => ({
      data: full ? snapshot.data : createEmptyAppData(),
      planning: {
        ...initialMetadata(context),
        access: older ? null : snapshot.access,
        revision: older ? null : snapshot.revision,
        today: older ? null : snapshot.today,
        gettingStarted: full ? (snapshot.gettingStarted ?? null) : null,
        orientationDismissed: older ? null : (snapshot.orientationDismissed ?? null),
        exampleDataAvailable: full ? (snapshot.exampleDataAvailable ?? null) : null,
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
    if (accessChanged) return acceptAccessChangeRead(context, snapshot, older)
    if (older) throw new PlanningCacheError('The canonical planning read was stale.')

    const commitment = attempt?.pending.commitment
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

    store.setState((state) => {
      const { phase } = state.planning
      const nextPhase: PlanningPhase = acknowledged
        ? { kind: 'ready', lastWrite: acknowledged }
        : phase.kind === 'writing'
          ? phase
          : { kind: 'ready', lastWrite: keptLastWrite(phase) }
      const gettingStartedPatch =
        snapshot.content !== 'unchanged' && snapshot.gettingStarted !== undefined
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
            : {}
      return {
        ...(snapshot.content === 'unchanged' ? {} : { data: snapshot.data }),
        planning: {
          ...state.planning,
          access: snapshot.access,
          revision: snapshot.revision,
          today: snapshot.today,
          phase: nextPhase,
          ...gettingStartedPatch,
          ...(snapshot.orientationDismissed !== undefined
            ? { orientationDismissed: snapshot.orientationDismissed }
            : {}),
          ...(snapshot.content !== 'unchanged' && snapshot.exampleDataAvailable !== undefined
            ? { exampleDataAvailable: snapshot.exampleDataAvailable }
            : {}),
        },
      }
    })
    if (remoteRevisionAdvanced) options.onRemoteRevisionAdvance?.()
    if (acknowledged && attempt === null && writeQueue.length > 0) drainWriteQueue()
    return true
  }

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
      return acceptRead(snapshot) ?? (await refresh({ quiet, full: true }))
    } catch (error) {
      if (!isCurrent(capturedGeneration, context)) return false
      if (sequence !== readSequence) return await (latestRead ?? false)
      if (controller.signal.aborted) return false
      if (getErrorDetails(error).status === 401) {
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
      controllers.delete(controller)
      if (readController === controller) readController = null
    }
  }

  function begin(): PlanningDraft {
    const state = store.getState()
    const { context, revision: baseRevision, access } = state.planning
    if (!canWritePlanning(access)) {
      throw new PlanningCacheError(
        'This planning view is read-only.',
        'E_AUTHORIZATION_DENIED',
        403
      )
    }
    if (!context || baseRevision === null || !isPlanningReadyForChange(state.planning)) {
      throw new PlanningCacheError('Planning is not ready for a new change.')
    }
    return Object.freeze({
      baseRevision,
      context,
      requestContext: Object.freeze({
        ...context,
        masqueradeToken: options.readMasqueradeToken(),
      }),
      generation,
    })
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
    const isContiguous = previousRevision === receipt.revision - 1
    const nonContiguousCommit = previousRevision !== null && receipt.revision > previousRevision + 1
    chainQueuedExpectedUpdatedAt(previousState.data, receipt)
    recordOwnSettingsSave(owner, receipt)

    const updatesCompany = receipt.changes.upserts.some((upsert) => upsert.entity === 'companies')
    if (
      isCurrent(draft.generation, draft.context) &&
      isContiguous &&
      !updatesCompany &&
      isTodayCurrent(previousState)
    ) {
      readSequence += 1
      latestRead = null
      readController?.abort()
      readController = null
      attempt = null
      const nextQueued = writeQueue[0]
      const nextPhase: PlanningPhase = nextQueued
        ? buildWritingPhase(nextQueued.owner.pending, null, listQueuedPending().slice(1))
        : {
            kind: 'ready',
            lastWrite: {
              kind: 'acknowledged',
              mutationId: pending.execution.mutationId,
              revision: receipt.revision,
            },
          }
      store.setState((state) => applyReceiptToState(state, receipt, nextPhase))
      return receipt
    }

    owner.pending = { ...owner.pending, commitment: { revision: receipt.revision } }
    store.setState((state) => {
      const writingPhase = buildWritingPhase(owner.pending, null)
      return isCurrent(draft.generation, draft.context) &&
        state.planning.revision === receipt.revision - 1
        ? applyReceiptToState(state, receipt, writingPhase)
        : { planning: { ...state.planning, phase: writingPhase } }
    })
    if (nonContiguousCommit) options.onRemoteRevisionAdvance?.()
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

  async function settleFailure(owner: AttemptOwner, error: unknown): Promise<never> {
    const details = getErrorDetails(error)
    if (error instanceof PlanningCacheError && error.uncertain) throw error
    if (details.status === 401) {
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
      if (isAttemptOwner(owner)) markRefused(owner, error, details.code)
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

  function beginAttempt(owner: AttemptOwner): void {
    owner.onStart?.()
    attempt = owner
    store.setState((current) => ({
      planning: { ...current.planning, phase: buildWritingPhase(owner.pending, null) },
    }))
  }

  async function runAttempt(owner: AttemptOwner): Promise<PlanningMutationSuccess | null> {
    followOwnSettingsSaves(owner)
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
      controllers.delete(controller)
      if (attempt === null) {
        drainWriteQueue()
      } else {
        const { phase } = store.getState().planning
        if (phase.kind === 'writing' && phase.readError !== null) {
          rejectQueued(new PlanningCacheError('Planning is not ready for a new change.'))
        }
      }
    }
  }

  async function execute(
    draft: PlanningDraft,
    intent: PlanningIntent,
    expectedUpdatedAt?: string,
    onStart?: () => void
  ): Promise<PlanningMutationSuccess | null> {
    const state = store.getState()
    if (!isCurrent(draft.generation, draft.context) || state.planning.revision === null) {
      throw new PlanningCacheError('Planning context changed before the change could be sent.')
    }
    if (!isPlanningReadyForChange(state.planning)) {
      throw new PlanningCacheError('Planning is not ready for a new change.')
    }
    const pending: PlanningPendingMutation = {
      kind: 'new',
      execution: cloneImmutable({
        mutationId: createMutationId(),
        baseRevision: draft.baseRevision,
        intent,
        ...(expectedUpdatedAt === undefined ? {} : { expectedUpdatedAt }),
      }),
    }
    const owner: AttemptOwner = onStart ? { pending, draft, onStart } : { pending, draft }
    const activeAttempt = attempt
    if (activeAttempt !== null) {
      return new Promise<PlanningMutationSuccess | null>((resolve, reject) => {
        writeQueue.push({ owner, resolve, reject })
        store.setState((current) => ({
          planning: { ...current.planning, phase: buildWritingPhase(activeAttempt.pending, null) },
        }))
      })
    }
    return runAttempt(owner)
  }

  return { setContext, refresh, begin, execute }
}
