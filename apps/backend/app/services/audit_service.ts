import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { auditActions, auditLog, type AuditOperation } from '#services/audit_event'

/** The audit trail, written in the caller's transaction. */
export class AuditService {
  /** The caller owns retry detection. One account operation can affect several companies. */
  async writeAudit(
    trx: TransactionClientContract,
    input: {
      companyId: string
      actorId: string | null
      action: AuditOperation
      entity: string
      entityId: string
      fields: string[]
    },
    now = new Date().toISOString()
  ) {
    await auditLog.record(
      {
        source: 'capacitylens',
        action: auditActions[input.action],
        outcome: 'succeeded',
        recordedAt: now,
        actor: input.actorId === null ? { kind: 'operator' } : { kind: 'user', id: input.actorId },
        scope: { type: 'company', id: input.companyId },
        subject: { type: input.entity, id: input.entityId },
        metadata: { operation: input.action, changedFields: input.fields },
      },
      { client: trx }
    )
  }
}
