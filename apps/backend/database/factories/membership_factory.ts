import factory from '@adonisjs/lucid/factories'
import { column } from '@adonisjs/lucid/orm'
import { DateTime } from 'luxon'
import { MembershipSchema } from '#database/schema'
import { timestampColumn } from '#services/models/scalar_column'

/**
 * A row of Access Control's `memberships` table. The product reads and writes memberships through
 * the package's service and has no model for them, so this one exists for test rows only.
 */
class Membership extends MembershipSchema {
  static table = 'memberships'

  @column.dateTime(timestampColumn('memberships', 'created_at'))
  declare createdAt: DateTime

  @column.dateTime(timestampColumn('memberships', 'updated_at'))
  declare updatedAt: DateTime
}

/** An active Owner membership: merge `userId`, `scopeId` and any other role or status. */
export const MembershipFactory = factory
  .define(Membership, () => ({
    role: 'owner',
    status: 'active',
    createdAt: DateTime.now(),
    updatedAt: DateTime.now(),
  }))
  .build()
