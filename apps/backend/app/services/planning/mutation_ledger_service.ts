import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import PlanningMutation from '#models/planning_mutation'
import { rowAttributes } from '#services/models/row_attributes'

/** The idempotency ledger: one commitment marker per committed planning mutation. */
export class MutationLedgerService {
  /** Whether this company already committed a mutation with this identity. */
  async isMutationCommitted(trx: TransactionClientContract, companyId: string, mutationId: string) {
    const marker = await PlanningMutation.query({ client: trx })
      .withScopes((scopes) => scopes.forCompany(companyId))
      .where('mutation_id', mutationId)
      .first()
    return Boolean(marker)
  }

  /** Records a committed mutation, and the restoration group it created, under its identity. */
  async recordCommittedMutation(
    trx: TransactionClientContract,
    marker: {
      companyId: string
      mutationId: string
      actorId: string
      revision: number
      restorationGroupId: string | null
      originSessionId: number | null
    },
    now = new Date().toISOString()
  ) {
    await PlanningMutation.create(rowAttributes(PlanningMutation, { ...marker, createdAt: now }), {
      client: trx,
    })
  }
}
