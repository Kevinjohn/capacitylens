import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { errors } from '@kevinjohn/adonisjs-lucid-scoped-models'
import Client from '#models/client'
import { ClientFactory } from '#database/factories/client_factory'
import { CompanyFactory } from '#database/factories/company_factory'
import { PlanningWriterService } from '#services/planning/planning_writer_service'
import { StateRepositoryService } from '#services/state_repository_service'
import { transactionalDatabase } from '#tests/helpers/transactional_database'

test.group('planning snapshot writes', (group) => {
  transactionalDatabase(group)

  test('a snapshot row saves changes in its original company and refuses a company change', async ({
    assert,
  }) => {
    await db.transaction(async (trx) => {
      await CompanyFactory.merge([
        { id: 'snapshot-local', name: 'Local' },
        { id: 'snapshot-foreign', name: 'Foreign' },
      ])
        .client(trx)
        .createMany(2)
      await ClientFactory.merge([
        { id: 'snapshot-client', companyId: 'snapshot-local', name: 'Original' },
        { id: 'snapshot-other', companyId: 'snapshot-foreign', name: 'Other' },
      ])
        .client(trx)
        .createMany(2)

      const state = await new StateRepositoryService().readStateWithClient(
        trx,
        'snapshot-local',
        true
      )
      const row = state.clients.find((client) => client.id === 'snapshot-client')!
      const writer = new PlanningWriterService()
      await writer.snapshotRow(Client, row, trx).merge({ name: 'Updated' }).save()
      const updated = await trx.from('clients').where('id', row.id).firstOrFail()
      const other = await trx.from('clients').where('id', 'snapshot-other').firstOrFail()
      assert.equal(updated.name, 'Updated')
      assert.equal(updated.company_id, 'snapshot-local')
      assert.equal(other.name, 'Other')
      assert.equal(other.company_id, 'snapshot-foreign')

      const next = { ...row, name: 'Updated' }
      const moved = writer.snapshotRow(Client, next, trx).merge({ companyId: 'snapshot-foreign' })
      await assert.rejects(() => moved.save(), errors.E_SCOPED_MODEL_IMMUTABLE_SCOPE)
      const after = await trx.from('clients').where('id', row.id).firstOrFail()
      assert.equal(after.company_id, 'snapshot-local')
      assert.equal(after.name, 'Updated')
    })
  })
})
