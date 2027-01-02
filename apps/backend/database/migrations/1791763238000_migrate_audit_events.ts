import { BaseSchema } from '@adonisjs/lucid/schema'
import { createAuditEventsTableV1 } from '@kevinjohn/adonisjs-audit-log'

// The action name each historical operation converts to. This copy is fixed: a later change to the
// live names in `#services/audit_event` must not change what this migration writes.
const actions = {
  'admission.completed': 'admission.completed',
  'allocation.create': 'allocation.create',
  'allocation.createGroup': 'allocation.create_group',
  'allocation.delete': 'allocation.delete',
  'allocation.deleteGroup': 'allocation.delete_group',
  'allocation.duplicate': 'allocation.duplicate',
  'allocation.reassign': 'allocation.reassign',
  'allocation.restoreGroup': 'allocation.restore_group',
  'allocation.update': 'allocation.update',
  'anonymise': 'company.anonymise',
  'catalogue.archive': 'catalogue.archive',
  'catalogue.create': 'catalogue.create',
  'catalogue.delete': 'catalogue.delete',
  'catalogue.restore': 'catalogue.restore',
  'catalogue.update': 'catalogue.update',
  'closure.create': 'closure.create',
  'closure.delete': 'closure.delete',
  'closure.update': 'closure.update',
  'company.initialized': 'company.initialized',
  'company.language.update': 'company.language.update',
  'csvImport': 'import.csv_applied',
  'demoCapture': 'company.demo_capture',
  'exampleData': 'company.example_data',
  'identity.credentials_changed': 'identity.credentials_changed',
  'identity.deleted': 'identity.deleted',
  'identity.owner_recovery_issued': 'identity.owner_recovery_issued',
  'import': 'import.applied',
  'invitation.accepted': 'invitation.accepted',
  'member-resource.linked': 'member_resource.linked',
  'member-resource.unlinked': 'member_resource.unlinked',
  'member.role_changed': 'member.role_changed',
  'member.sessions.revoke': 'member.sessions.revoke',
  'member.status_changed': 'member.status_changed',
  'ownership.transferred': 'ownership.transferred',
  'resource.archive': 'resource.archive',
  'resource.create': 'resource.create',
  'resource.restore': 'resource.restore',
  'resource.update': 'resource.update',
  'settings.update': 'settings.update',
  'timeOff.create': 'time_off.create',
  'timeOff.delete': 'time_off.delete',
  'timeOff.deleteGroup': 'time_off.delete_group',
  'timeOff.repeat': 'time_off.repeat',
  'timeOff.restoreGroup': 'time_off.restore_group',
  'timeOff.update': 'time_off.update',
  // Earlier releases also recorded operations that are no longer produced.
  'allocation.repeat': 'allocation.repeat',
  'planning.restoreGroup': 'planning.restore_group',
  'catalogue.unarchive': 'catalogue.restore',
  'resource.unarchive': 'resource.restore',
  'identity.masquerade_started': 'identity.masquerade_started',
  'identity.masquerade_ended': 'identity.masquerade_ended',
  'invitation.created': 'invitation.created',
  'invitation.revoked': 'invitation.revoked',
  'joining-policy.updated': 'joining_policy.updated',
  'member.access_enabled': 'member.access_enabled',
  'member.access_disabled': 'member.access_disabled',
  'member.password_reset_requested': 'member.password_reset_requested',
  'member.removed': 'member.removed',
  'membership.joined': 'membership.joined',
  'create': 'legacy.create',
  'update': 'legacy.update',
  'delete': 'legacy.delete',
  'archive': 'legacy.archive',
  'unarchive': 'legacy.restore',
  'restore': 'legacy.restore',
  'softDelete': 'legacy.soft_delete',
  'purge': 'legacy.purge',
  'sessionsRevoke': 'legacy.sessions_revoke',
  'memberSignInTrackingChange': 'member.sign_in_tracking_change',
}

// Keep the original data in SQLite, including entries whose accounts or companies no longer exist.
const columns = `recorded_at, action, source, outcome, actor_kind, actor_id, scope_type, scope_id,
  subject_type, subject_id, metadata`
const converted = `SELECT created_at, mapping.value, 'capacitylens', 'succeeded',
    CASE WHEN actor_id IS NULL THEN 'operator' ELSE 'user' END, actor_id, 'company', company_id,
    CASE WHEN entity_id IS NOT NULL THEN entity END, entity_id,
    json_set(coalesce(details, '{}'), '$.legacyId', entry.id, '$.operation', operation,
      '$.entity', entity, '$.legacyUpdatedAt', updated_at)
  FROM audit_entries AS entry JOIN json_each(?) AS mapping ON mapping.key = entry.operation`

export default class extends BaseSchema {
  protected tableName = 'audit_events'

  async up() {
    // Lucid holds the SQLite write transaction across creation, copy, verification and retirement.
    createAuditEventsTableV1(this.schema, { tableName: this.tableName })
    this.defer(async (db) => {
      const unmapped = await db
        .from('audit_entries')
        .whereNotIn('operation', Object.keys(actions))
        .first()
      if (unmapped)
        throw new Error('Unmapped audit operation. The original audit history is unchanged.')
      const invalid = await db
        .from('audit_entries')
        .whereNotNull('details')
        .whereRaw("json_type(details) != 'object'")
        .first()
      if (invalid)
        throw new Error('Invalid audit metadata. The original audit history is unchanged.')
      const bindings = [JSON.stringify(actions)]
      await db.rawQuery(
        `INSERT INTO audit_events (${columns}) ${converted} ORDER BY entry.rowid`,
        bindings
      )

      // Every projected row includes its unique legacy ID and company. Exact membership plus
      // equal counts rules out missing, changed, duplicated or reassigned events.
      const differences = await db.rawQuery(
        `${converted} EXCEPT SELECT ${columns} FROM audit_events LIMIT 1`,
        bindings
      )
      const counts = await db.rawQuery(`SELECT
        (SELECT count(*) FROM audit_entries) AS entries, (SELECT count(*) FROM audit_events) AS events`)
      if (differences.length || counts[0].entries !== counts[0].events) {
        throw new Error('Audit history did not reconcile. The original audit history is unchanged.')
      }
    })
    this.schema.dropTable('audit_entries')
  }

  async down() {
    throw new Error('Restore the pre-upgrade backup to revert the audit history migration.')
  }
}
