import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import type { LucidModel, LucidRow } from '@adonisjs/lucid/types/model'
import { ROLES } from '@capacitylens/shared/account/types'
import { buildActiveData } from '@capacitylens/shared/domain/lifecycle'
import type { AppData, AppDataKey } from '@capacitylens/shared/types/entities'
import Company from '#models/company'
import { productModels, companyRows } from '#services/models/product_models'
import { StateRepositoryService } from '#services/state_repository_service'
import { projectStateForReader } from '#services/planning/state_projection'
import { KEYS, type Row, buildFixture, findStored } from '#tests/helpers/state/model_round_trip'
import { transactionalDatabase } from '#tests/helpers/transactional_database'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { rowAttributes } from '#services/models/row_attributes'
import { insertProductRows } from '#tests/helpers/product_rows'

const stateRepository = new StateRepositoryService()

test.group('state rows read without models', (group) => {
  /**
   * Stores the round-trip fixture, which writes every column with a value, for two companies,
   * through the model factories. Everything runs in one managed transaction; the group's global
   * transaction removes it after the test.
   */
  function withStoredFixture(read: (trx: TransactionClientContract) => Promise<void>) {
    const { data, updates } = buildFixture()
    return db.transaction(async (trx) => {
      for (const key of KEYS) await insertProductRows(key, data[key], trx)
      for (const { key, row } of updates) {
        const stored: LucidRow = await findStored(key, row, trx)
        await stored.merge(rowAttributes(productModels[key], row)).save()
      }
      await read(trx)
    })
  }

  /** The same company slice read through hydrated models and their serialisation. */
  async function readThroughModels(trx: TransactionClientContract, companyId: string) {
    const data: Partial<Record<AppDataKey, Row[]>> = {}
    for (const key of KEYS) {
      const rows: LucidRow[] =
        key === 'companies'
          ? await Company.query({ client: trx }).where('id', companyId)
          : await companyRows(key, companyId, trx)
      data[key] = rows.map((row) => row.serialize())
    }
    return data as unknown as AppData
  }

  /**
   * Counts every product row hydrated as a model instance from now until the test ends, when
   * `cleanup` restores the models. The returned function reports the rows hydrated and the
   * listeners left on `trx` while one `read` runs.
   */
  function countModelWork(cleanup: (callback: () => void) => void) {
    let hydrated = 0
    const models = Object.values(productModels) as LucidModel[]
    for (const Model of models) {
      const create = Model.$createFromAdapterResult
      Model.$createFromAdapterResult = function (...input: Parameters<typeof create>) {
        hydrated++
        return create.apply(this, input)
      } as typeof create
    }
    cleanup(() => {
      for (const Model of models) {
        delete (Model as Partial<Pick<LucidModel, '$createFromAdapterResult'>>)
          .$createFromAdapterResult
      }
    })
    return async (trx: TransactionClientContract, read: () => Promise<unknown>) => {
      const listeners = () => trx.listenerCount('commit') + trx.listenerCount('rollback')
      const before = { hydrated, listeners: listeners() }
      await read()
      return { hydrated: hydrated - before.hydrated, listeners: listeners() - before.listeners }
    }
  }

  transactionalDatabase(group)

  test('a state read equals the same rows read through models, for each company and role', async ({
    assert,
  }) => {
    await withStoredFixture(async (trx) => {
      for (const companyId of ['a-studio', 'a-loft']) {
        const read = await stateRepository.readStateWithClient(trx, companyId, true)
        const modelled = await readThroughModels(trx, companyId)
        // Byte-for-byte: the same keys, values and key order as the hydrated serialisation.
        assert.equal(JSON.stringify(read), JSON.stringify(modelled), companyId)
        assert.deepEqual(read, modelled, companyId)
        for (const key of KEYS) {
          for (const row of read[key] as unknown as Row[]) {
            assert.equal(key === 'companies' ? row.id : row.companyId, companyId, key)
          }
        }
        assert.deepEqual(
          await stateRepository.readStateWithClient(trx, companyId),
          buildActiveData(modelled),
          companyId
        )
        for (const role of ROLES) {
          assert.deepEqual(
            projectStateForReader(buildActiveData(read), companyId, role),
            projectStateForReader(buildActiveData(modelled), companyId, role),
            `${companyId} ${role}`
          )
        }
      }
    })
  })

  test('the fixture covers every column kind the read converts', async ({ assert }) => {
    await withStoredFixture(async (trx) => {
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
      for (const Model of Object.values(productModels) as LucidModel[]) {
        assert.equal(Model.$computedDefinitions.size, 0, Model.name)
        assert.isFalse(Model.$hooks.has('before:fetch'), Model.name)
        assert.isFalse(Model.$hooks.has('after:fetch'), Model.name)
        for (const [name, column] of Model.$columnsDefinitions) {
          assert.isFalse(column.hasGetter || column.hasSetter, `${Model.name}.${name}`)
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

  test('a mutation expands only locally selected allocation resources and series', async ({
    assert,
  }) => {
    await withStoredFixture(async (trx) => {
      const local = await stateRepository.readStateWithClient(trx, 'a-studio', true)
      const foreign = await stateRepository.readStateWithClient(trx, 'a-loft', true)
      const allocation = local.allocations[0]!
      const foreignAllocation = foreign.allocations[0]!
      const resource = local.resources.find((row) => row.id === allocation.resourceId)!
      const resources = ['selected', 'series', 'unrelated'].map((name) => ({
        ...resource,
        id: `test-resource-${name}`,
      }))
      await insertProductRows('resources', resources, trx)
      const allocations = [
        {
          ...allocation,
          id: 'test-selected',
          resourceId: resources[0]!.id,
          seriesId: 'test-series',
        },
        { ...allocation, id: 'test-resource', resourceId: resources[0]!.id, seriesId: null },
        { ...allocation, id: 'test-series', resourceId: resources[1]!.id, seriesId: 'test-series' },
        { ...allocation, id: 'test-unrelated', resourceId: resources[2]!.id, seriesId: null },
        { ...foreignAllocation, id: 'test-foreign', seriesId: 'test-series' },
      ]
      await insertProductRows('allocations', allocations, trx)

      const readIds = async (allocationIds: string[], resourceIds: string[] = []) => {
        const read = await stateRepository.readMutationStateWithClient(trx, 'a-studio', {
          allocationIds,
          resourceIds,
          timeOffIds: [],
        })
        return read.allocations.map((row) => row.id).sort()
      }
      // The shared series ID must never let a foreign allocation select local rows.
      assert.deepEqual(await readIds(['test-foreign']), [])
      const selected = ['test-resource', 'test-selected', 'test-series']
      assert.deepEqual(await readIds(['test-selected']), selected)
      assert.deepEqual(await readIds(['test-selected', 'test-foreign']), selected)
      assert.deepEqual(await readIds([], [resources[2]!.id]), ['test-unrelated'])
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
