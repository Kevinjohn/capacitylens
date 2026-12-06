import { BaseSchema } from '@adonisjs/lucid/schema'

// Account Admission 0.10.0 indexes status-filtered approval pages and the clearing of a deleted
// approver from other rows. Released databases already have the table, so the indexes are added here.
export default class extends BaseSchema {
  protected tableName = 'account_admissions'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.index(
        ['approval_status', 'created_at', 'id'],
        'account_admissions_status_created_at_id_index'
      )
      table.index(['approval_actor_id'], 'account_admissions_approval_actor_id_index')
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex([], 'account_admissions_status_created_at_id_index')
      table.dropIndex([], 'account_admissions_approval_actor_id_index')
    })
  }
}
