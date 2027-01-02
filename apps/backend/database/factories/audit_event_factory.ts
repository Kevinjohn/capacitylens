import db from '@adonisjs/lucid/services/db'
import { auditActions, type AuditOperation } from '#services/audit_event'

type AuditEventFixture = {
  companyId: string
  actorId?: string | null
  operation: AuditOperation
  entity?: string | null
  entityId?: string | null
  changedFields?: string[]
  recordedAt: string
}

/** Inserts a valid audit event row for storage-level tests. */
export async function insertAuditEvent({
  companyId,
  actorId = null,
  operation,
  entity = null,
  entityId = null,
  changedFields,
  recordedAt,
}: AuditEventFixture) {
  const metadata = {
    operation,
    ...(changedFields ? { changedFields } : {}),
    ...(entityId === null && entity !== null ? { entity } : {}),
  }
  const [id] = await db.table('audit_events').insert({
    action: auditActions[operation],
    outcome: 'succeeded',
    source: 'capacitylens',
    actor_kind: actorId === null ? 'system' : 'user',
    actor_id: actorId,
    scope_type: 'company',
    scope_id: companyId,
    subject_type: entityId === null ? null : entity,
    subject_id: entityId,
    recorded_at: recordedAt,
    metadata,
  })
  return id
}

/** Inserts multiple audit event fixtures for retention and replay tests. */
export async function insertAuditEvents(entries: AuditEventFixture[]) {
  return Promise.all(entries.map((entry) => insertAuditEvent(entry)))
}
