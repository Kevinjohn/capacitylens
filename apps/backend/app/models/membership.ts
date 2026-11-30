import type { ISOTimestamp } from '@capacitylens/shared/types/entities'
import { isoTimestampColumn } from '@kevinjohn/adonisjs-lucid-checked-columns'
import { MembershipSchema } from '#database/schema'
import { column } from '@adonisjs/lucid/orm'

/**
 * A person's role in one company, in Access Control's `memberships` table. The package's
 * membership service reads and writes these rows; `scopeId` is the company id.
 */
export default class Membership extends MembershipSchema {
  @column(isoTimestampColumn('memberships', 'created_at'))
  declare createdAt: ISOTimestamp

  @column(isoTimestampColumn('memberships', 'updated_at'))
  declare updatedAt: ISOTimestamp
}
