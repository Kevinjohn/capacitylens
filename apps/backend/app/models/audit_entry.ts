import type { ISOTimestamp } from '@capacitylens/shared/types/entities'
import { isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { AuditEntrySchema } from '#database/schema'
import { compose } from '@adonisjs/core/helpers'
import { column } from '@adonisjs/lucid/orm'
import { withCompanyScope } from '#services/models/scoped_model'

/** One company audit entry; `details` holds its JSON-encoded changed fields. */
export default class AuditEntry extends compose(AuditEntrySchema, withCompanyScope) {
  @column(isoTimestampColumn('audit_entries', 'created_at')) declare createdAt: ISOTimestamp
  @column(isoTimestampColumn('audit_entries', 'updated_at')) declare updatedAt: ISOTimestamp
}
