import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import type { LucidModel, LucidRow } from '@adonisjs/lucid/types/model'
import { ROLES } from '@capacitylens/shared/account/types'
import { buildActiveData } from '@capacitylens/shared/domain/lifecycle'
import type { AppData, AppDataKey } from '@capacitylens/shared/types/entities'
import Company from '#models/company'
import { productModels, companyRows } from '#services/models/product_models'
import { StateRepositoryService } from '#services/state_repository_service'
import { transformState } from '#transformers/state_transformer'
import { KEYS, type Row, buildFixture, findStored } from '#tests/helpers/state/model_round_trip'
import { transactionalDatabase } from '#tests/helpers/transactional_database'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { rowAttributes } from '#services/models/row_attributes'
import { transformRow } from '#transformers/row_transformer'
import { insertProductRows } from '#tests/helpers/product_rows'

const stateRepository = new StateRepositoryService()

test.group('state rows read without models', (group) => {
  const softDeleted = ['disciplines', 'phases', 'allocations', 'timeOff', 'closures'] as const
  type SoftDeletedKey = (typeof softDeleted)[number]

  /** The `deleted_at` value written to each soft-deleted fixture row. */
  const DELETED_AT = '2026-11-25 10:11:12'

  /**
   * Stores the round-trip fixture, which writes every column with a value, for two companies,
   * through the model factories, then soft-deletes one extra row of each soft-deletable table and
   * passes `read` the id of each deleted row. Everything runs in one managed transaction; the
   * group's global transaction removes it after the test.
   */
  function withStoredFixture(
    read: (trx: TransactionClientContract, deleted: Record<SoftDeletedKey, string>) => Promise<void>
  ) {
    const { data, updates } = buildFixture()
    const deleted = {} as Record<SoftDeletedKey, string>
    for (const key of softDeleted) {
      const row = data[key].find((candidate) => candidate.companyId === 'a-studio')!
      const id = `${String(row.id)}-deleted`
      data[key].push({ ...row, id })
      deleted[key] = id
    }
    return db.transaction(async (trx) => {
      for (const key of KEYS) await insertProductRows(key, data[key], trx)
      for (const { key, row } of updates) {
        const stored: LucidRow = await findStored(key, row, trx)
        await stored.merge(rowAttributes(productModels[key], row)).save()
      }
      for (const key of softDeleted) {
        await trx
          .from(productModels[key].table)
          .where('id', deleted[key])
          .update({ deleted_at: DELETED_AT })
      }
      await read(trx, deleted)
    })
  }

  /** The same company slice read through hydrated models and the row transformer. */
  async function readThroughModels(trx: TransactionClientContract, companyId: string) {
    const data: Partial<Record<AppDataKey, Row[]>> = {}
    for (const key of KEYS) {
      const rows: LucidRow[] =
        key === 'companies'
          ? await Company.query({ client: trx }).where('id', companyId)
          : await companyRows(key, companyId, trx)
      data[key] = rows.map(transformRow)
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
    for (const model of models) {
      const create = model.$createFromAdapterResult
      model.$createFromAdapterResult = function (...input: Parameters<typeof create>) {
        hydrated++
        return create.apply(this, input)
      } as typeof create
    }
    cleanup(() => {
      for (const model of models) {
        delete (model as Partial<Pick<LucidModel, '$createFromAdapterResult'>>)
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
        await dbAssert.assertHas(
          productModels[key].table,
          { id: deleted[key], deleted_at: DELETED_AT },
          1
        )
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
