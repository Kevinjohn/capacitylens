import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { auditActions, type AuditOperation } from '#services/audit_event'
import { AuditService } from '#services/audit_service'
import { freshDatabase } from '#tests/helpers/fresh_database'

test.group('transactional company audit', (group) => {
  group.setup(() => freshDatabase())

  test('every operation records once with the original operation, fields, time and full-length IDs', async ({
    db: dbAssert,
  }) => {
    const service = new AuditService()
    const operations = Object.keys(auditActions) as AuditOperation[]
    const now = '2026-07-18T00:00:00.123Z'
    const companyId = crypto.randomUUID()
    const actorId = 'a'.repeat(128)
    const entityId = 'r'.repeat(128)
    await db.transaction(async (trx) => {
      for (const action of operations) {
        await service.writeAudit(
          trx,
          {
            action,
            companyId,
            actorId,
            entity: 'resources',
            entityId,
            fields: ['name'],
          },
          now
        )
      }
    })
    await dbAssert.assertCount('audit_events', operations.length)
    for (const operation of operations) {
      await dbAssert.assertHas(
        'audit_events',
        {
          scope_type: 'company',
          scope_id: companyId,
          source: 'capacitylens',
          actor_kind: 'user',
          actor_id: actorId,
          subject_type: 'resources',
          subject_id: entityId,
          recorded_at: now,
          action: auditActions[operation],
          outcome: 'succeeded',
          operation_id: null,
          metadata: JSON.stringify({ operation, changedFields: ['name'] }),
        },
        1
      )
    }
  })

  test('a rollback after recording removes the event with the transaction', async ({
    assert,
    db: dbAssert,
  }) => {
    const companyId = crypto.randomUUID()
    const trx = await db.transaction()
    try {
      await new AuditService().writeAudit(trx, {
        action: 'company.initialized',
        companyId,
        actorId: null,
        entity: 'company',
        entityId: companyId,
        fields: ['owner'],
      })
      const row = await trx.from('audit_events').where('scope_id', companyId).firstOrFail()
      assert.include(row, { actor_kind: 'operator', actor_id: null, action: 'company.initialized' })
    } finally {
      await trx.rollback()
    }
    await dbAssert.assertMissing('audit_events', { scope_id: companyId })
  })
})
