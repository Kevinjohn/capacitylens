import factory from '@adonisjs/lucid/factories'
import AuditEntry from '#models/audit_entry'

/** An audit entry with no details: merge `companyId`, `actorId`, `operation`, `entity` and `entityId`. */
export const AuditEntryFactory = factory
  .define(AuditEntry, ({ faker }) => ({
    id: faker.string.uuid(),
    details: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }))
  .build()
