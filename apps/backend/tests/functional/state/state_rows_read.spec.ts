import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import type { LucidModel } from '@adonisjs/lucid/types/model'
import { ROLES } from '@capacitylens/shared/account/types'
import { buildActiveData } from '@capacitylens/shared/domain/lifecycle'
import type { AppData } from '@capacitylens/shared/types/entities'
import Company from '#models/company'
import { productModels } from '#services/models/product_models'
import { tables } from '#services/models/product_tables'
import { StateRepositoryService } from '#services/state_repository_service'
import { transformState } from '#transformers/state_transformer'
import { KEYS, type Row } from '#tests/helpers/state/model_round_trip'
import {
  DELETED_AT,
  countModelWork,
  readThroughModels,
  softDeleted,
  withStoredFixture,
} from '#tests/helpers/state/state_rows_read'
import { transactionalDatabase } from '#tests/helpers/transactional_database'

const stateRepository = new StateRepositoryService()

test.group('state rows read without models', (group) => {
  transactionalDatabase(group)

  test('a state read equals the same rows read through models, for each company and role', async ({
    assert,
  }) => {
    await withStoredFixture(async (trx, deleted) => {
      const deletedIds = new Set<string>(Object.values(deleted))
      for (const companyId of ['a-studio', 'a-loft']) {
        const read = await stateRepository.readStateWithClient(trx, companyId, true)
        const modelled = await readThroughModels(trx, companyId)
        // Byte-for-byte: the same keys, values and key order as the hydrated serialisation.
        assert.equal(JSON.stringify(read), JSON.stringify(modelled), companyId)
        assert.deepEqual(read, modelled, companyId)
        for (const key of KEYS) {
          for (const row of read[key] as unknown as Row[]) {
            assert.equal(key === 'companies' ? row.id : row.companyId, companyId, key)
            assert.isFalse(deletedIds.has(row.id as string), `${key} ${String(row.id)}`)
          }
        }
        assert.deepEqual(
          await stateRepository.readStateWithClient(trx, companyId),
          buildActiveData(modelled),
          companyId
        )
        for (const role of ROLES) {
          assert.deepEqual(
            transformState(buildActiveData(read), companyId, role),
            transformState(buildActiveData(modelled), companyId, role),
            `${companyId} ${role}`
          )
        }
      }
    })
  })

  test('the fixture covers every column kind the read converts', async ({
    assert,
    db: dbAssert,
  }) => {
    await withStoredFixture(async (trx, deleted) => {
      const read = await stateRepository.readStateWithClient(trx, 'a-studio', true)
      for (const key of KEYS) assert.isNotEmpty(read[key], key)
      const stored = await trx.from('companies').where('id', 'a-studio').firstOrFail()
      assert.oneOf(stored.disciplines_enabled, [0, 1])
      assert.isString(stored.working_days)
      const [company] = read.companies
      assert.isBoolean(company!.disciplinesEnabled)
      assert.isArray(company!.workingDays)
      assert.match(String(company!.updatedAt), /\.\d{3}Z$/)
      const client = read.clients.find((row) => row.isPrivate)
      assert.exists(client, 'a private client')
      assert.exists(
        read.resources.find((row) => row.archivedAt !== null),
        'an archived resource'
      )
      assert.exists(
        read.allocations.find((row) => row.projectId === null),
        'a nullable column left empty'
      )
      for (const key of softDeleted) {
        await dbAssert.assertHas(tables[key], { id: deleted[key], deleted_at: DELETED_AT }, 1)
      }
      for (const model of Object.values(productModels) as LucidModel[]) {
        assert.equal(model.$computedDefinitions.size, 0, model.name)
        assert.isFalse(model.$hooks.has('after:fetch'), model.name)
        for (const [name, column] of model.$columnsDefinitions) {
          assert.isFalse(column.hasGetter || column.hasSetter, `${model.name}.${name}`)
        }
      }
    })
  })

  test('a mutation read keeps each row as the whole-company read has it', async ({ assert }) => {
    await withStoredFixture(async (trx) => {
      const full = await stateRepository.readStateWithClient(trx, 'a-studio', true)
      const [allocation] = full.allocations
      const scoped = await stateRepository.readMutationStateWithClient(trx, 'a-studio', {
        allocationIds: [allocation!.id],
        resourceIds: [],
        timeOffIds: [],
      })
      assert.isNotEmpty(scoped.allocations)
      for (const key of KEYS) {
        const expected = (full[key] as unknown as Row[]).filter((row) =>
          (scoped[key] as unknown as Row[]).some((candidate) => candidate.id === row.id)
        )
        assert.deepEqual(
          scoped[key],
          key === 'allocations' || key === 'timeOff' ? expected : full[key],
          key
        )
      }
    })
  })

  test('a read builds no model instance and leaves no transaction listener', async ({
    assert,
    cleanup,
  }) => {
    await withStoredFixture(async (trx) => {
      const countWork = countModelWork(cleanup)
      let read: AppData | undefined
      const full = await countWork(trx, async () => {
        read = await stateRepository.readStateWithClient(trx, 'a-studio', true)
      })
      assert.deepEqual(full, { hydrated: 0, listeners: 0 })
      const scoped = await countWork(trx, () =>
        stateRepository.readMutationStateWithClient(trx, 'a-studio', {
          allocationIds: [],
          resourceIds: [read!.resources[0]!.id],
          timeOffIds: [],
        })
      )
      assert.deepEqual(scoped, { hydrated: 0, listeners: 0 })
      // The same rows as models register two listeners each, so the count would show them.
      const modelled = await countWork(trx, () => readThroughModels(trx, 'a-studio'))
      assert.isAbove(modelled.hydrated, 0)
      assert.equal(modelled.listeners, modelled.hydrated * 2)
    })
  })

  test('a query that cannot be built fails the read and leaves no read without a handler', async ({
    assert,
    cleanup,
  }) => {
    const unhandled: unknown[] = []
    const record = (reason: unknown) => unhandled.push(reason)
    const originalQuery = Company.query
    process.on('unhandledRejection', record)
    Company.query = (() => {
      throw new Error('company query refused')
    }) as typeof Company.query
    cleanup(() => {
      Company.query = originalQuery
      process.off('unhandledRejection', record)
    })
    for (const scope of [undefined, { allocationIds: [], resourceIds: [], timeOffIds: [] }]) {
      // The allocation and time-off reads start before the company query is built; they must
      // still settle under the read once the transaction behind them has rolled back.
      await assert.rejects(
        () =>
          db.transaction((trx) =>
            scope
              ? stateRepository.readMutationStateWithClient(trx, 'a-studio', scope)
              : stateRepository.readStateWithClient(trx, 'a-studio', true)
          ),
        'company query refused'
      )
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
    assert.deepEqual(unhandled, [])
  })
})
