import { inject } from '@adonisjs/core'
import {
  buildActiveData,
  archiveImpact,
  archiveRecovery,
} from '@capacitylens/shared/domain/lifecycle'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { AppData, ISODate } from '@capacitylens/shared/types/entities'
import type { buildGettingStartedSteps } from '@capacitylens/shared/domain/gettingStarted'
import accessControl from '#config/access_control'
import capacitylens from '#config/capacitylens'
import { isCompanyEmptyOfUserContent } from '#services/example_company'
import { GettingStartedService } from '#services/getting_started_service'
import { readCompanyToday } from '#services/company_today'
import Company from '#models/company'
import { StateRepositoryService } from '#services/state_repository_service'
import { projectStateForReader } from '#services/planning/state_projection'
import type { CurrentActor } from '#services/auth/current_actor_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import { PlanningExecutionService } from '#services/planning/planning_execution_service'
import {
  PlanningAccessService,
  type PlanningAccess,
} from '#services/planning/planning_access_service'
import {
  changesNothing,
  isRestorationInvalidated,
  listAuditedEntities,
  buildProjectionChanges,
} from '#services/planning/mutation_changes'
import { AuditService } from '#services/audit_service'
import { buildSaveAdvisory } from '#services/planning/save_advisory'
import { RestorationService } from '#services/planning/restoration_service'
import { MutationLedgerService } from '#services/planning/mutation_ledger_service'
import {
  NO_HISTORY,
  PlanningHistoryService,
  type HistoryEntries,
  type HistoryEntry,
  type HistoryOwner,
} from '#services/planning/planning_history_service'
import { buildInverseIntent } from '#services/planning/inverse'
import { resolveMutationScope } from '#services/planning/mutation_scope'
import type {
  PlanningHistoryState,
  PlanningHistoryStepInput,
  PlanningIntent,
  PlanningMutationInput,
  PlanningMutationSuccess,
} from '#validators/planning/contracts'
import EmptyHistoryException from '#exceptions/empty_history_exception'
import PlanningAuthorizationException from '#exceptions/planning_authorization_exception'
import MutationIdReusedException from '#exceptions/mutation_id_reused_exception'
import NoChangeException from '#exceptions/no_change_exception'
import RestorationConfirmationRequiredException from '#exceptions/restoration_confirmation_required_exception'
import RestorationConfirmationStaleException from '#exceptions/restoration_confirmation_stale_exception'

export type { PlanningAccess }

type GettingStartedSteps = ReturnType<typeof buildGettingStartedSteps>

/** One planning mutation in the caller's transaction, by its verified actor. */
export interface PlanningMutationOptions {
  trx: TransactionClientContract
  actor: CurrentActor
  companyId: string
  input: PlanningMutationInput
}

/** One step back or forward through the caller's own history, in the caller's transaction. */
export interface PlanningHistoryStepOptions {
  trx: TransactionClientContract
  actor: CurrentActor
  companyId: string
  input: PlanningHistoryStepInput
  step: 'undo' | 'redo'
}

interface PlanningReadBase {
  companyId: string
  revision: number
  access: PlanningAccess
  /** The company's current calendar date in its own time zone. */
  today: ISODate
  /** Whether the reading page can undo or redo; both false when it named no history. */
  history: PlanningHistoryState
  /** Whether the company dismissed its getting-started panel; null under View as member. */
  gettingStartedDismissed: boolean | null
  /** Whether the signed-in actor dismissed the product orientation banner for this company. */
  orientationDismissed: boolean
}

/** A planning read: the complete projected data, or none when the reader named the current
 * revision as the one it already holds. */
export type PlanningRead =
  | (PlanningReadBase & {
      content: 'full'
      data: AppData
      /** Company getting-started milestones and dismissal; null under View as member. */
      gettingStarted: { dismissed: boolean; steps: GettingStartedSteps } | null
      /** Whether the caller may add example data to this company (empty including inactive rows). */
      exampleDataAvailable: boolean
    })
  | (PlanningReadBase & { content: 'unchanged' })

interface CommitOptions {
  trx: TransactionClientContract
  actor: CurrentActor
  companyId: string
  meta: Pick<
    PlanningMutationInput,
    'mutationId' | 'baseRevision' | 'confirmedRestorationCount' | 'expectedUpdatedAt' | 'historyId'
  >
  step: 'new' | 'undo' | 'redo'
  /** The intent of a new change; a history step takes its intent from the stored entry. */
  supplied: PlanningIntent | null
  readNow: () => number
}

interface BuildNextEntriesOptions {
  step: 'new' | 'undo' | 'redo'
  current: HistoryEntries | null
  committed: { intent: PlanningIntent; reverse: PlanningIntent }
}

/** Planning reads and committed changes in the caller's transaction. */
@inject()
export class PlanningService {
  #planningRevisions: PlanningRevisionService
  #stateRepository: StateRepositoryService
  #audit: AuditService
  #access: PlanningAccessService
  #execution: PlanningExecutionService
  #restoration: RestorationService
  #ledger: MutationLedgerService
  #history: PlanningHistoryService
  #gettingStarted: GettingStartedService

  constructor(
    planningRevisions: PlanningRevisionService,
    stateRepository: StateRepositoryService,
    audit: AuditService,
    access: PlanningAccessService,
    execution: PlanningExecutionService,
    restoration: RestorationService,
    ledger: MutationLedgerService,
    history: PlanningHistoryService,
    gettingStarted: GettingStartedService
  ) {
    this.#planningRevisions = planningRevisions
    this.#stateRepository = stateRepository
    this.#audit = audit
    this.#access = access
    this.#execution = execution
    this.#restoration = restoration
    this.#ledger = ledger
    this.#history = history
    this.#gettingStarted = gettingStarted
  }

  /** Resolves current planning access, revision and rows from the same database snapshot. When
   * `page.ifRevision` is exactly the current revision the rows are neither read nor sent: the reply
   * carries only the access, revision, company date and history. */
  async readPlanning(
    {
      actor,
      trx,
      readNow = Date.now,
    }: { actor: CurrentActor; trx: TransactionClientContract; readNow?: () => number },
    companyId: string,
    page?: { sessionId: number; historyId?: string; ifRevision?: number }
  ): Promise<PlanningRead> {
    const planningAccess = await this.#access.resolvePlanningAccess({ actor, trx }, companyId)
    const revision = await this.#planningRevisions.getPlanningRevision(trx, companyId)
    const unchanged = page?.ifRevision === revision
    const data = unchanged
      ? null
      : await this.#stateRepository.readStateWithClient(trx, companyId, true)
    // An unchanged read needs only the company's time zone for its date.
    const company = data
      ? data.companies.find((row) => row.id === companyId)
      : await Company.query({ client: trx }).where('id', companyId).select('timezone').first()
    const isMasquerading = planningAccess.actorId !== planningAccess.effectiveActorId
    const gettingStartedDismissed = isMasquerading
      ? null
      : await this.#gettingStarted.isGettingStartedDismissed(trx, companyId)
    const base: PlanningReadBase = {
      companyId,
      revision,
      access: planningAccess,
      today: readCompanyToday(company?.timezone ?? null, capacitylens.fixedToday, readNow()),
      history:
        page?.historyId === undefined || !planningAccess.canWrite
          ? NO_HISTORY
          : await this.#history.readHistoryState({
              trx,
              owner: {
                companyId,
                sessionId: page.sessionId,
                actorId: planningAccess.actorId,
                historyId: page.historyId,
              },
              revision,
              readNow,
            }),
      gettingStartedDismissed,
      orientationDismissed: await this.#gettingStarted.isOrientationDismissed(
        trx,
        companyId,
        planningAccess.actorId
      ),
    }
    if (!data) return { ...base, content: 'unchanged' }
    const activeData = buildActiveData(data)
    const gettingStarted =
      gettingStartedDismissed === null
        ? null
        : {
            dismissed: gettingStartedDismissed,
            steps: await this.#gettingStarted.readGettingStartedSteps(trx, companyId, activeData),
          }
    const exampleDataAvailable =
      !isMasquerading &&
      accessControl.can(planningAccess.role, 'members:manage') &&
      isCompanyEmptyOfUserContent(data)
    return {
      ...base,
      content: 'full',
      data: projectStateForReader(activeData, companyId, planningAccess.role),
      gettingStarted,
      exampleDataAvailable,
    }
  }

  /** Read only recoverable identities under the current transactional write permission. */
  async readArchiveRecovery(
    { actor, trx }: { actor: CurrentActor; trx: TransactionClientContract },
    companyId: string
  ) {
    const planningAccess = await this.#access.resolvePlanningAccess({ actor, trx }, companyId)
    if (!planningAccess.canWrite) {
      throw new PlanningAuthorizationException()
    }
    const data = await this.#stateRepository.readStateWithClient(trx, companyId, true)
    return archiveRecovery(data, companyId, planningAccess.role)
  }

  /** Commits one deliberate operation, its revision, audit entry and identity as one atomic unit. */
  mutatePlanning(
    { trx, actor, companyId, input }: PlanningMutationOptions,
    readNow: () => number = Date.now
  ) {
    return this.#commit({
      trx,
      actor,
      companyId,
      meta: input,
      step: 'new',
      supplied: input.intent,
      readNow,
    })
  }

  /** Commits the caller's latest undoable or redoable change as one ordinary mutation. */
  stepPlanningHistory(
    { trx, actor, companyId, input, step }: PlanningHistoryStepOptions,
    readNow: () => number = Date.now
  ) {
    return this.#commit({ trx, actor, companyId, meta: input, step, supplied: null, readNow })
  }

  /**
   * Ends the caller's history after the server refused one of its steps. A stored change that can no
   * longer be applied would otherwise stay on top and block every change beneath it. Preserve
   * history that advanced between the refused step and this cleanup transaction.
   */
  async abandonPlanningHistory(
    {
      trx,
      actor,
      companyId,
      historyId,
      expectedRevision,
    }: Pick<PlanningHistoryStepOptions, 'trx' | 'actor' | 'companyId'> & {
      historyId: string
      expectedRevision: number
    },
    readNow: () => number = Date.now
  ) {
    const planningAccess = await this.#access.resolvePlanningAccess({ actor, trx }, companyId)
    const owner = {
      companyId,
      sessionId: actor.sessionId,
      actorId: planningAccess.actorId,
      historyId,
    }
    const revision = await this.#planningRevisions.getPlanningRevision(trx, companyId)
    if (revision !== expectedRevision) return
    if (await this.#history.readHistory({ trx, owner, revision, readNow })) {
      await this.#history.discardHistory(trx, companyId)
    }
  }

  async #commit({
    trx,
    actor,
    companyId,
    meta: input,
    step,
    supplied,
    readNow,
  }: CommitOptions): Promise<PlanningMutationSuccess> {
    const planningAccess = await this.#access.resolvePlanningAccess({ actor, trx }, companyId)
    if (!planningAccess.canWrite) {
      throw new PlanningAuthorizationException()
    }
    if (await this.#ledger.isMutationCommitted(trx, companyId, input.mutationId)) {
      throw new MutationIdReusedException()
    }
    this.#planningRevisions.assertPlanningBaseRevision(
      input.baseRevision,
      await this.#planningRevisions.getPlanningRevision(trx, companyId)
    )
    const owner: HistoryOwner | null =
      input.historyId === undefined
        ? null
        : {
            companyId,
            sessionId: actor.sessionId,
            actorId: planningAccess.actorId,
            historyId: input.historyId,
          }
    const current = owner
      ? await this.#history.readHistory({ trx, owner, revision: input.baseRevision, readNow })
      : null
    const entry = step === 'undo' ? current?.past.at(-1) : current?.future.at(-1)
    const requested = supplied ?? (step === 'undo' ? entry?.inverse : entry?.forward)
    if (!requested) {
      throw new EmptyHistoryException(
        step === 'undo' ? 'There is nothing to undo.' : 'There is nothing to redo.'
      )
    }
    // A single-entity change reads only the rows its rules, advisory, receipt and audit reach.
    const scope = resolveMutationScope(requested)
    const before = scope
      ? await this.#stateRepository.readMutationStateWithClient(trx, companyId, scope)
      : await this.#stateRepository.readStateWithClient(trx, companyId, true)
    const working = structuredClone(before)
    const execution = await this.#execution.executePlanningIntent({
      trx,
      companyId,
      intent: requested,
      accessGrant: planningAccess,
      data: working,
      identity: {
        actorId: planningAccess.actorId,
        sessionId: actor.sessionId,
        mutationId: input.mutationId,
      },
      expectedUpdatedAt: input.expectedUpdatedAt,
    })
    const { restoration, written, intent } = execution
    // archiveImpact measures the active projection itself. Passing the full state keeps an active row
    // whose parent is already archived measurable: it hides nothing more, so every count is zero.
    const archived =
      intent.operation === 'catalogue.archive'
        ? archiveImpact(before, intent.entity.entity, intent.entity.id)
        : undefined
    if (changesNothing(written)) {
      throw new NoChangeException('The operation does not change planning data.')
    }
    // Private names and activity kind can change what a saved before-image may safely reveal.
    // A restoration group is valid only until one of those fields actually changes.
    const endsRecovery = isRestorationInvalidated(intent, written)
    if (endsRecovery) {
      const count = await this.#restoration.countRestorableItems(trx, companyId)
      if (
        input.confirmedRestorationCount !== undefined &&
        input.confirmedRestorationCount !== count
      ) {
        throw new RestorationConfirmationStaleException(count)
      }
      if (count > 0 && input.confirmedRestorationCount === undefined) {
        throw new RestorationConfirmationRequiredException(count)
      }
      await this.#restoration.discardRestorationGroups(trx, companyId)
    }
    const revision = await this.#planningRevisions.advancePlanningRevision(trx, companyId)
    await this.#ledger.recordCommittedMutation(trx, {
      companyId,
      mutationId: input.mutationId,
      actorId: planningAccess.actorId,
      revision,
      restorationGroupId: restoration.replacementGroupId,
      originSessionId: restoration.replacementGroupId ? actor.sessionId : null,
    })
    // The receipt carries the rows this commit changed, as the writer's own read shows them.
    const changed = buildProjectionChanges(
      projectStateForReader(buildActiveData(before), companyId, planningAccess.role),
      projectStateForReader(buildActiveData(working), companyId, planningAccess.role)
    )
    await this.#audit.writeAudit(trx, {
      companyId,
      actorId: planningAccess.actorId,
      action: intent.operation,
      entity: 'planning',
      entityId: input.mutationId,
      fields: listAuditedEntities(written, before, working),
    })
    // A restore cannot be reversed from the rows alone; the entry it came from holds its counterpart.
    const reverse =
      intent.operation === 'planning.restoreGroup'
        ? ((step === 'undo' ? entry?.forward : step === 'redo' ? entry?.inverse : null) ?? null)
        : buildInverseIntent(intent, before, companyId, restoration)
    // Earlier values must not outlive a privacy change, and a change that cannot be reversed ends
    // the history rather than leaving a gap in it.
    let history = NO_HISTORY
    if (!owner || endsRecovery || !reverse) {
      await this.#history.discardHistory(trx, companyId)
    } else {
      history = await this.#history.writeHistory({
        trx,
        owner,
        revision,
        entries: buildNextEntries({ step, current, committed: { intent, reverse } }),
        step,
        readNow,
      })
    }
    return {
      status: 'committed',
      mutationId: input.mutationId,
      revision,
      restoration,
      changes: changed,
      history,
      ...(archived ? { archived } : {}),
      ...buildSaveAdvisory(intent, buildActiveData(working), companyId),
    }
  }
}

/** Moves the committed change onto the stack its step fills, and off the one it came from. */
function buildNextEntries({ step, current, committed }: BuildNextEntriesOptions): HistoryEntries {
  const past = current?.past ?? []
  const future = current?.future ?? []
  const done: HistoryEntry = { forward: committed.intent, inverse: committed.reverse }
  if (step === 'new') return { past: [...past, done], future: [] }
  if (step === 'redo') return { past: [...past, done], future: future.slice(0, -1) }
  return {
    past: past.slice(0, -1),
    future: [...future, { forward: committed.reverse, inverse: committed.intent }],
  }
}
