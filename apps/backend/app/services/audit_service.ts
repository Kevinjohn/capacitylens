import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import AuditEntry from '#models/audit_entry'
import { rowAttributes } from '#services/models/row_attributes'

/** The audit trail, written in the caller's transaction. */
export class AuditService {
  /** Records one audit entry in the caller's transaction; `now` defaults to the current time. */
  async writeAudit(
    trx: TransactionClientContract,
    input: {
      companyId: string
      /** Null when no signed-in person acted, as for operator commands. */
      actorId: string | null
      action: string
      entity: string
      entityId: string
      fields: string[]
    },
    now = new Date().toISOString()
  ) {
    await AuditEntry.create(
      rowAttributes(AuditEntry, {
        id: crypto.randomUUID(),
        companyId: input.companyId,
        actorId: input.actorId,
        operation: input.action,
        entity: input.entity,
        entityId: input.entityId,
        details: JSON.stringify({ changedFields: input.fields }),
        createdAt: now,
        updatedAt: now,
      }),
      { client: trx }
    )
  }
}
