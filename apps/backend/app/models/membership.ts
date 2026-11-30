import { MembershipSchema } from '#database/schema'
import { column } from '@adonisjs/lucid/orm'
import type { DateTime } from 'luxon'
import { timestampColumn } from '#services/models/scalar_column'

/**
 * A person's role in one company, in Access Control's `memberships` table. The package's
 * membership service reads and writes these rows; `scopeId` is the company id.
 */
export default class Membership extends MembershipSchema {
  @column.dateTime(timestampColumn('memberships', 'created_at'))
  declare createdAt: DateTime

  @column.dateTime(timestampColumn('memberships', 'updated_at'))
  declare updatedAt: DateTime
}
