// Tracks and monotonically advances each company's planning revision counter inside transactions.

import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import CompanyPlanningRevision from '#models/company_planning_revision'
import { inject } from '@adonisjs/core'
import { PlanningEventsService } from '#services/planning/planning_events_service'

const revisionsByTransaction = new WeakMap<
  TransactionClientContract,
  Map<string, Promise<number>>
>()

/**
 * The company planning revision. The per-transaction advances stay module state, so every instance
 * advances a company once per transaction.
 */
@inject()
export class PlanningRevisionService {
  #planningEvents: PlanningEventsService

  constructor(planningEvents: PlanningEventsService) {
    this.#planningEvents = planningEvents
  }

  #ensureTransactionRevisions(trx: TransactionClientContract) {
    let revisions = revisionsByTransaction.get(trx)
    if (!revisions) {
      revisions = new Map()
      revisionsByTransaction.set(trx, revisions)
    }
    return revisions
  }

  /** Reads the current company planning revision; a company without a revision row reads as zero. */
  async getPlanningRevision(trx: TransactionClientContract, companyId: string): Promise<number> {
    const row = await trx
      .from('company_planning_revisions')
      .where('company_id', companyId)
      .select('revision')
      .first()
    const revision = row ? Number(row.revision) : 0
    if (!Number.isSafeInteger(revision) || revision < 0) {
      throw new Error(`Invalid planning revision for company ${companyId}.`)
    }
    return revision
  }

  /** Advances a company's planning revision once per supplied transaction. */
  advancePlanningRevision(trx: TransactionClientContract, companyId: string): Promise<number> {
    const revisions = this.#ensureTransactionRevisions(trx)
    const existing = revisions.get(companyId)
    if (existing) return existing

    const pending = (async () => {
      const current = await trx
        .from('company_planning_revisions')
        .where('company_id', companyId)
        .select('revision')
        .first()
      if (current) {
        const revision = Number(current.revision)
        if (
          !Number.isSafeInteger(revision) ||
          revision < 0 ||
          revision === Number.MAX_SAFE_INTEGER
        ) {
          throw new Error(`Invalid planning revision for company ${companyId}.`)
        }
        await trx
          .from('company_planning_revisions')
          .where('company_id', companyId)
          .increment('revision', 1)
        const nextRevision = revision + 1
        trx.once('commit', () => this.#planningEvents.publish(companyId, nextRevision))
        return nextRevision
      }
      await CompanyPlanningRevision.create({ companyId, revision: 1 }, { client: trx })
      trx.once('commit', () => this.#planningEvents.publish(companyId, 1))
      return 1
    })()
    revisions.set(companyId, pending)
    return pending
  }
}
