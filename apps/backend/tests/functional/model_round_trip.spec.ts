import { test } from '@japa/runner'
import { errors } from '@kevinjohn/adonisjs-lucid-scoped-models'
import type { LucidRow } from '@adonisjs/lucid/types/model'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { buildCompanyExport } from '#services/export/company_export'
import { SCOPED_KEYS } from '@capacitylens/shared/types/entities'
import Client from '#models/client'
import Company from '#models/company'
import { rowAttributes } from '#services/models/row_attributes'
import { freshDatabase } from '#tests/helpers/fresh_database'
import app from '@adonisjs/core/services/app'
import { CompanyImportService } from '#services/company_import_service'
import InvariantViolationException from '#exceptions/invariant_violation_exception'
import { PlanningEventsService } from '#services/planning/planning_events_service'
import { PlanningRevisionService } from '#services/planning_revision_service'
import { StateRepositoryService } from '#services/state_repository_service'
import {
  type Row,
  KEYS,
  modelOf,
  buildFixture,
  readStored,
  storeWith,
  findStored,
} from '#tests/helpers/state/model_round_trip'

const companyImports = await app.container.make(CompanyImportService)
const planningRevisions = new PlanningRevisionService(new PlanningEventsService())
const stateRepository = new StateRepositoryService()

test.group('model round trip', (group) => {
  group.setup(() => freshDatabase())

  async function storeModels(
    trx: TransactionClientContract,
    data: ReturnType<typeof buildFixture>['data']
  ) {
    for (const key of KEYS) {
      const model = modelOf(key)
      for (const row of data[key]) {
        await model.create(rowAttributes(model, row), { client: trx })
      }
    }
  }

  test('an import stores each row as the model stores it', async ({ assert }) => {
    const { data, updates } = buildFixture()
    const companyId = String(data.companies[0]!.id)
    await storeWith(async (trx) => {
      await storeModels(trx, data)
      // An export refuses the fixture's private Internal client and its allocation's project
      // attribution, so those two rows keep their seed values.
      const exportable = updates.filter(({ key }) => key !== 'clients' && key !== 'allocations')
      for (const { key, row } of exportable) {
        const stored: LucidRow = await findStored(key, row, trx)
        await stored.merge(rowAttributes(modelOf(key), row)).save()
      }
      const before = await readStored(trx)
      const document = buildCompanyExport(
        await stateRepository.readStateWithClient(trx, companyId, true),
        {
          companyId,
          completeness: 'full',
        }
      )
      document.data.companies[0]!.name = 'Wayne Enterprises Restored'
      const revision = await planningRevisions.getPlanningRevision(trx, companyId)
      await companyImports.applyCompanyImport(
        trx,
        companyId,
        document,
        revision,
        'actor-alfred-pennyworth'
      )
      const after = await readStored(trx)
      for (const key of SCOPED_KEYS) {
        assert.isNotEmpty(
          after[key]!.filter((row) => row.company_id === companyId),
          key
        )
        assert.deepEqual(after[key], before[key], key)
      }
      const company = (rows: Row[] | undefined) => rows!.find((row) => row.id === companyId)!
      assert.deepEqual(company(after.companies), {
        ...company(before.companies),
        name: 'Wayne Enterprises Restored',
      })
    })
  })

  test('a batch import refuses a column that changes the destination company', async ({
    assert,
  }) => {
    const { data } = buildFixture()
    const companyId = String(data.companies[0]!.id)
    await storeWith(async (trx) => {
      await storeModels(trx, data)
      const before = await stateRepository.readStateWithClient(trx, companyId, true)
      const document = buildCompanyExport(before, { companyId, completeness: 'full' })
      document.data.companies[0]!.name += ' Restored'
      const column = Client.$getColumn('companyId')!
      Client.$columnsDefinitions.set('companyId', {
        ...column,
        prepare: () => data.companies[1]!.id,
      })
      try {
        await assert.rejects(
          () =>
            trx.transaction((nested) =>
              companyImports.applyCompanyImport(
                nested,
                companyId,
                document,
                0,
                'actor-alfred-pennyworth'
              )
            ),
          InvariantViolationException
        )
      } finally {
        Client.$columnsDefinitions.set('companyId', column)
      }
      assert.deepEqual(await stateRepository.readStateWithClient(trx, companyId, true), before)
    })
  })

  test('a created row keeps its own id', async ({ assert }) => {
    const { data } = buildFixture()
    await storeWith(async (trx) => {
      const company = await Company.create(rowAttributes(Company, data.companies[0]!), {
        client: trx,
      })
      assert.equal(company.id, data.companies[0]!.id)
      const client = await Client.create(rowAttributes(Client, data.clients[0]!), { client: trx })
      assert.equal(client.id, data.clients[0]!.id)
    })
  })

  test('client updates and deletes bind the original company exactly once', async ({ assert }) => {
    const { data } = buildFixture()
    await storeWith(async (trx) => {
      await Company.create(rowAttributes(Company, data.companies[0]!), { client: trx })
      const client = await Client.create(rowAttributes(Client, data.clients[0]!), { client: trx })
      const statements: { sql: string; bindings: unknown[] }[] = []
      const capture = (query: { sql: string; bindings: unknown[] }) => {
        if (/^(update|delete)\b/i.test(query.sql)) statements.push(query)
      }
      const knex = trx.getWriteClient()
      knex.on('query', capture)
      try {
        await client.merge({ name: 'Updated client' }).save()
        await client.delete()
      } finally {
        knex.off('query', capture)
      }
      assert.lengthOf(statements, 2)
      for (const { sql, bindings } of statements) {
        assert.lengthOf(sql.match(/\bcompany_id\b/g) ?? [], 1, sql)
        assert.deepEqual(
          bindings.filter((value) => value === client.companyId),
          [client.companyId]
        )
      }
      assert.isNull(await trx.from('clients').where('id', client.id).first())
    })
  })

  test('a scoped model refuses creation without a valid company', async ({ assert }) => {
    const { data } = buildFixture()
    await storeWith(async (trx) => {
      await Company.create(rowAttributes(Company, data.companies[0]!), { client: trx })
      for (const companyId of [undefined, null, '', ' ', 42, {}, 'x'.repeat(256)]) {
        await assert.rejects(
          () =>
            Client.create(rowAttributes(Client, { ...data.clients[0]!, companyId }), {
              client: trx,
            }),
          errors.E_SCOPED_MODEL_MISSING_WRITE_SCOPE
        )
      }
    })
  })

  test('a scoped model refuses to move a stored row to another company', async ({ assert }) => {
    const { data } = buildFixture()
    const [wayne, stark] = data.companies
    const row = data.clients.find((client) => client.companyId === wayne!.id)!
    await storeWith(async (trx) => {
      for (const company of [wayne!, stark!]) {
        await Company.create(rowAttributes(Company, company), { client: trx })
      }
      const client = await Client.create(rowAttributes(Client, row), { client: trx })
      client.companyId = String(stark!.id)
      await assert.rejects(() => client.save(), errors.E_SCOPED_MODEL_IMMUTABLE_SCOPE)
      client.companyId = ' '
      await assert.rejects(() => client.delete(), errors.E_SCOPED_MODEL_IMMUTABLE_SCOPE)
      assert.isNotNull(await trx.from('clients').where('id', String(row.id)).first())
      client.companyId = String(wayne!.id)
      await client.delete()
      assert.isNull(await trx.from('clients').where('id', String(row.id)).first())
    })
  })

  test('a timestamp that is not the canonical UTC ISO string is refused on write', async ({
    assert,
    db: dbAssert,
  }) => {
    const { data } = buildFixture()
    const row = data.clients[0]!
    // The column refuses the value while preparing the insert, before any statement reaches the
    // database, so the write needs neither a transaction nor its company row.
    await assert.rejects(
      () => Client.create(rowAttributes(Client, { ...row, updatedAt: '2026-11-24T10:11:12Z' })),
      /Invalid timestamp value for clients\.updated_at/
    )
    await dbAssert.assertMissing('clients', { id: String(row.id) })
  })
})
