import { BaseSchema } from '@adonisjs/lucid/schema'
import { retainDeletedRows, retained } from '#database/migration_helpers'

const PLANNING_MUTATIONS_RESTORATION_INDEX =
  'planning_mutations_company_id_actor_id_origin_session_id_restoration_group_id_index'

/**
 * Permanently removes soft-deleted planning rows and drops the retired server-side undo
 * (`planning_histories`) and deletion-restoration (`deleted_batches`, `deleted_rows`) schema.
 */
export default class extends BaseSchema {
  protected tableName = 'planning_mutations'

  async up() {
    // Purge any rows still soft-deleted so dropping deleted_at never resurrects them. Deferred
    // calls run in order with the schema calls, so the purge finishes before the columns go.
    this.defer(async (db) => {
      for (const table of retained) {
        await db.from(table).whereNotNull('deleted_at').delete()
      }
    })

    // Drop triggers referencing deleted_batches / deleted_batch_id before dropping columns.
    this.schema.raw('DROP TRIGGER IF EXISTS deleted_batches_active_row_abort')
    this.schema.raw('DROP TRIGGER IF EXISTS deleted_batches_company_immutable')

    for (const table of retained) {
      this.schema.raw(`DROP TRIGGER IF EXISTS ${table}_deleted_batch_insert`)
      this.schema.raw(`DROP TRIGGER IF EXISTS ${table}_deleted_batch_update`)
      this.schema.raw(`DROP INDEX IF EXISTS ${table}_deleted_batch_id_index`)
      this.schema.raw(`ALTER TABLE ${table} DROP COLUMN deleted_batch_id`)
      this.schema.raw(`ALTER TABLE ${table} DROP COLUMN deleted_at`)
    }

    this.schema.dropTableIfExists('deleted_rows')
    this.schema.dropTableIfExists('deleted_batches')
    this.schema.dropTableIfExists('planning_histories')

    this.schema.raw(`DROP INDEX IF EXISTS ${PLANNING_MUTATIONS_RESTORATION_INDEX}`)
    this.schema.raw('ALTER TABLE planning_mutations DROP COLUMN restoration_group_id')
    this.schema.raw('ALTER TABLE planning_mutations DROP COLUMN origin_session_id')
  }

  async down() {
    this.schema.createTable('deleted_batches', (table) => {
      table.string('id').primary()
      table
        .string('company_id')
        .notNullable()
        .references('id')
        .inTable('companies')
        .onDelete('CASCADE')
      table.string('actor_id').notNullable()
      table
        .integer('account_session_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('account_sessions')
        .onDelete('CASCADE')
      table.string('mutation_id').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('consumed_at').nullable()
      table.index(['company_id'])
      table.index(['account_session_id'])
    })
    this.schema.createTable('deleted_rows', (table) => {
      table.increments('id')
      table
        .string('deleted_batch_id')
        .notNullable()
        .references('id')
        .inTable('deleted_batches')
        .onDelete('CASCADE')
      table.string('entity').notNullable()
      table.string('row_id').notNullable()
      table.text('row_json').notNullable()
      table.unique(['deleted_batch_id', 'entity', 'row_id'])
    })
    for (const table of retained) {
      retainDeletedRows(this.schema, table)
    }
    this.schema.raw(
      `CREATE TRIGGER deleted_batches_active_row_abort BEFORE DELETE ON deleted_batches WHEN ${retained.map((name) => `EXISTS (SELECT 1 FROM ${name} WHERE deleted_batch_id = OLD.id AND deleted_at IS NULL)`).join(' OR ')} BEGIN SELECT RAISE(ABORT, 'active row cannot belong to deletion group'); END`
    )
    this.schema.raw(
      "CREATE TRIGGER deleted_batches_company_immutable BEFORE UPDATE OF company_id ON deleted_batches WHEN NEW.company_id <> OLD.company_id BEGIN SELECT RAISE(ABORT, 'company_id is immutable'); END"
    )
    this.schema.createTable('planning_histories', (table) => {
      table.string('company_id').primary().references('id').inTable('companies').onDelete('CASCADE')
      table
        .integer('account_session_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('account_sessions')
        .onDelete('CASCADE')
      table.string('actor_id').notNullable()
      table.string('history_id').notNullable()
      table.integer('revision').notNullable()
      table.json('entries_json').notNullable()
      table.check('revision >= 0')
    })
    this.schema.alterTable('planning_mutations', (table) => {
      table.string('restoration_group_id').nullable()
      table.integer('origin_session_id').nullable()
      table.index(
        ['company_id', 'actor_id', 'origin_session_id', 'restoration_group_id'],
        PLANNING_MUTATIONS_RESTORATION_INDEX
      )
    })
  }
}
