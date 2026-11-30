import { randomUUID } from 'node:crypto'
import { UserSchema } from '#database/schema'
import { beforeCreate, beforeSave, column } from '@adonisjs/lucid/orm'

export default class User extends UserSchema {
  // Identities use UUIDs; without this Lucid replaces the id with SQLite's row id after insert.
  static selfAssignPrimaryKey = true

  @column({ serializeAs: null })
  declare password: string | null

  /**
   * A new identity gets its UUID and creation time. `PackageCallbacksProvider` adds the hook that
   * admits only the first invited identity before the first company exists.
   */
  @beforeCreate()
  static assignIdentity(user: User) {
    // The column is declared as always present, but a model created without an id has none yet.
    const draft: { id?: string } = user
    draft.id ??= randomUUID()
    user.createdAt = new Date().toISOString()
  }

  @beforeSave()
  static touch(user: User) {
    user.updatedAt = new Date().toISOString()
  }
}
