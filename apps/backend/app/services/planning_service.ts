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
import { isCompanyEmptyOfUserContent } from '@capacitylens/shared/data/internalClient'
import { GettingStartedService } from '#services/getting_started_service'
import { readCompanyToday } from '#services/company_today'
import { nextMondayAfterWeekend } from '#database/seed_data/demo_days'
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
  listAuditedEntities,
  buildLifecycleProjectionChanges,
  buildWrittenProjectionChanges,
} from '#services/planning/mutation_changes'
import { AuditService } from '#services/audit_service'
import { buildSaveAdvisory } from '#services/planning/save_advisory'
import { MutationLedgerService } from '#services/planning/mutation_ledger_service'
import { resolveMutationScope } from '#services/planning/mutation_scope'
import type { PlanningMutationInput, PlanningMutationSuccess } from '#validators/planning/contracts'
import PlanningAuthorizationException from '#exceptions/planning_authorization_exception'
import MutationIdReusedException from '#exceptions/mutation_id_reused_exception'
import NoChangeException from '#exceptions/no_change_exception'

export type { PlanningAccess }

type GettingStartedSteps = ReturnType<typeof buildGettingStartedSteps>

const LIFECYCLE_OPERATIONS = new Set([
  'catalogue.archive',
  'catalogue.restore',
  'resource.archive',
  'resource.restore',
])

/** One planning mutation in the caller's transaction, by its verified actor. */
export interface PlanningMutationOptions {
  trx: TransactionClientContract
  actor: CurrentActor
  companyId: string
  input: PlanningMutationInput
}

interface PlanningReadBase {
  companyId: string
  revision: number
  access: PlanningAccess
  /** The company's current calendar date in its own time zone. */
  today: ISODate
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
      /** One-time starting focus for weekend disposable demos; never changes the company's date. */
      initialScheduleDate?: ISODate
      /** Company getting-started milestones and dismissal; null under View as member. */
      gettingStarted: { dismissed: boolean; steps: GettingStartedSteps } | null
      /** Whether the caller may add example data to this company (empty including inactive rows). */
      exampleDataAvailable: boolean
    })
  | (PlanningReadBase & { content: 'unchanged' })

/** Planning reads and committed changes in the caller's transaction. */
@inject()
export class PlanningService {
  #planningRevisions: PlanningRevisionService
  #stateRepository: StateRepositoryService
  #audit: AuditService
  #access: PlanningAccessService
  #execution: PlanningExecutionService
  #ledger: MutationLedgerService
  #gettingStarted: GettingStartedService

  constructor(
    planningRevisions: PlanningRevisionService,
    stateRepository: StateRepositoryService,
    audit: AuditService,
    access: PlanningAccessService,
    execution: PlanningExecutionService,
    ledger: MutationLedgerService,
    gettingStarted: GettingStartedService
  ) {
    this.#planningRevisions = planningRevisions
    this.#stateRepository = stateRepository
    this.#audit = audit
    this.#access = access
    this.#execution = execution
    this.#ledger = ledger
    this.#gettingStarted = gettingStarted
  }

  /** Resolves current planning access, revision and rows from the same database snapshot. When
   * `page.ifRevision` is exactly the current revision the rows are neither read nor sent: the reply
   * carries only the access, revision and company date. */
  async readPlanning(
    {
      actor,
      trx,
      readNow = Date.now,
    }: { actor: CurrentActor; trx: TransactionClientContract; readNow?: () => number },
    companyId: string,
    page?: { ifRevision?: number }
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
    const initialScheduleDate = capacitylens.demo ? nextMondayAfterWeekend(base.today) : null
    return {
      ...base,
      content: 'full',
      data: projectStateForReader(activeData, companyId, planningAccess.role),
      ...(initialScheduleDate ? { initialScheduleDate } : {}),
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

  /**
   * Commits one deliberate operation, its revision, audit entry and idempotency marker atomically.
   * Concurrency is enforced per row via `expectedUpdatedAt` rather than whole-company revision locks.
   */
  async mutatePlanning({
    trx,
    actor,
    companyId,
    input,
  }: PlanningMutationOptions): Promise<PlanningMutationSuccess> {
    const planningAccess = await this.#access.resolvePlanningAccess({ actor, trx }, companyId)
    if (!planningAccess.canWrite) {
      throw new PlanningAuthorizationException()
    }
    if (await this.#ledger.isMutationCommitted(trx, companyId, input.mutationId)) {
      throw new MutationIdReusedException()
    }
    // A single-entity change reads only the rows its rules, advisory, receipt and audit reach.
    const scope = resolveMutationScope(input.intent)
    const before = scope
      ? await this.#stateRepository.readMutationStateWithClient(trx, companyId, scope)
      : await this.#stateRepository.readStateWithClient(trx, companyId, true)
    const execution = await this.#execution.executePlanningIntent({
      trx,
      companyId,
      intent: input.intent,
      accessGrant: planningAccess,
      data: before,
      expectedUpdatedAt: input.expectedUpdatedAt,
    })
    const { after, written, intent } = execution
    // archiveImpact measures the active projection itself. Passing the full state keeps an active row
    // whose parent is already archived measurable: it hides nothing more, so every count is zero.
    const archived =
      intent.operation === 'catalogue.archive'
        ? archiveImpact(before, intent.entity.entity, intent.entity.id)
        : undefined
    if (changesNothing(written)) {
      throw new NoChangeException('The operation does not change planning data.')
    }
    const revision = await this.#planningRevisions.advancePlanningRevision(trx, companyId)
    await this.#ledger.recordCommittedMutation(trx, {
      companyId,
      mutationId: input.mutationId,
      actorId: planningAccess.actorId,
      revision,
    })
    const beforeActive = buildActiveData(before)
    const afterActive = buildActiveData(after)
    const changed = LIFECYCLE_OPERATIONS.has(intent.operation)
      ? buildLifecycleProjectionChanges(beforeActive, afterActive, planningAccess.role)
      : buildWrittenProjectionChanges(written, beforeActive, afterActive, planningAccess.role)
    await this.#audit.writeAudit(trx, {
      companyId,
      actorId: planningAccess.actorId,
      action: intent.operation,
      entity: 'planning',
      entityId: input.mutationId,
      fields: listAuditedEntities(written, beforeActive, afterActive),
    })
    return {
      status: 'committed',
      mutationId: input.mutationId,
      revision,
      changes: changed,
      ...(archived ? { archived } : {}),
      ...buildSaveAdvisory(intent, afterActive, companyId),
    }
  }
}
