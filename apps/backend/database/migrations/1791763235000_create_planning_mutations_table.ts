import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'planning_mutations'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table
        .string('company_id')
        .notNullable()
        .references('id')
        .inTable('companies')
        .onDelete('CASCADE')
      table.string('mutation_id').notNullable()
      table.string('actor_id').notNullable()
      table.integer('revision').notNullable()
      table.primary(['company_id', 'mutation_id'])
      table.check('revision >= 0')
      table.timestamp('created_at').notNullable()
      table.index(['created_at'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
