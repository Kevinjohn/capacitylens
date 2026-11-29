import type { TransactionClientContract } from '@adonisjs/lucid/types/database'

/** The idempotency ledger: one commitment marker per committed planning mutation. */
export class MutationLedgerService {
  /** Whether this company already committed a mutation with this identity. */
  async isMutationCommitted(trx: TransactionClientContract, companyId: string, mutationId: string) {
    const marker = await trx
      .from('planning_mutations')
      .where({ company_id: companyId, mutation_id: mutationId })
      .select('mutation_id')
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
    // The commitment marker, not a product row.
    await trx.table('planning_mutations').insert({
      company_id: marker.companyId,
      mutation_id: marker.mutationId,
      actor_id: marker.actorId,
      revision: marker.revision,
      restoration_group_id: marker.restorationGroupId,
      origin_session_id: marker.originSessionId,
      created_at: now,
    })
  }
}
