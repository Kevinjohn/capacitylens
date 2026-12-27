import { inject } from '@adonisjs/core'
import { forScopeQuery } from '@kevinjohn/adonisjs-lucid-scoped-models'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { AppData } from '@capacitylens/shared/types/entities'
import { buildActiveData } from '@capacitylens/shared/domain/lifecycle'
import { buildGettingStartedSteps } from '@capacitylens/shared/domain/gettingStarted'
import { StateRepositoryService } from '#services/state_repository_service'
import InvariantViolationException from '#exceptions/invariant_violation_exception'

/** Dismissal inserts use the database client directly, without a model's write hooks. */
function buildDismissal(companyId: string, now: string) {
  // Company keys follow Access Control's 254-character limit and must be nonblank for scoped reads.
  if (typeof companyId !== 'string' || companyId.trim() === '' || companyId.length > 254) {
    throw new InvariantViolationException('A dismissal requires a valid company ID.')
  }
  return { id: crypto.randomUUID(), company_id: companyId, created_at: now, updated_at: now }
}

/** The company's getting-started milestones and per-user orientation dismissals. */
@inject()
export class GettingStartedService {
  #stateRepository: StateRepositoryService

  constructor(stateRepository: StateRepositoryService) {
    this.#stateRepository = stateRepository
  }

  /** The company's getting-started milestones, from the same active projection the planning read uses. */
  async readGettingStartedSteps(
    trx: TransactionClientContract,
    companyId: string,
    activeData?: AppData
  ) {
    const resolved =
      activeData ??
      buildActiveData(await this.#stateRepository.readStateWithClient(trx, companyId, true))
    return buildGettingStartedSteps(resolved)
  }

  /** Whether the company has dismissed its getting-started panel. */
  async isGettingStartedDismissed(trx: TransactionClientContract, companyId: string) {
    const row = await forScopeQuery(trx, {
      table: 'company_getting_started_dismissals',
      column: 'company_id',
      scopeId: companyId,
    }).first()
    return Boolean(row)
  }

  /** Records the company's dismissal once; a repeat is ignored. */
  async dismissGettingStarted(trx: TransactionClientContract, companyId: string, now: string) {
    await trx
      .table('company_getting_started_dismissals')
      .insert(buildDismissal(companyId, now))
      .onConflict('company_id')
      .ignore()
  }

  /** Whether the user has dismissed the product orientation banner for a company. */
  async isOrientationDismissed(trx: TransactionClientContract, companyId: string, userId: string) {
    const row = await forScopeQuery(trx, {
      table: 'product_orientation_dismissals',
      column: 'company_id',
      scopeId: companyId,
    })
      .where('user_id', userId)
      .first()
    return Boolean(row)
  }

  /** Records the user's product orientation dismissal once; a repeat is ignored. */
  async dismissOrientation(
    trx: TransactionClientContract,
    companyId: string,
    userId: string,
    now: string
  ) {
    await trx
      .table('product_orientation_dismissals')
      .insert({ ...buildDismissal(companyId, now), user_id: userId })
      .onConflict(['company_id', 'user_id'])
      .ignore()
  }
}
