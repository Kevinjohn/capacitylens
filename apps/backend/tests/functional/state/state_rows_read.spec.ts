import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { LucidModel, LucidRow } from '@adonisjs/lucid/types/model'
import { ROLES } from '@capacitylens/shared/account/types'
import { buildActiveData } from '@capacitylens/shared/domain/lifecycle'
import type { AppData, AppDataKey } from '@capacitylens/shared/types/entities'
import Company from '#models/company'
import { companyRows, productModels } from '#services/models/product_models'
import { tables } from '#services/models/product_tables'
import { rowAttributes } from '#services/models/row_attributes'
import { StateRepositoryService } from '#services/state_repository_service'
import { transformRow } from '#transformers/row_transformer'
import { transformState } from '#transformers/state_transformer'
import { freshDatabase } from '#tests/helpers/fresh_database'
import { KEYS, type Row, buildFixture, findStored } from '#tests/helpers/state/model_round_trip'

const stateRepository = new StateRepositoryService()
const softDeleted = ['disciplines', 'phases', 'allocations', 'timeOff', 'closures'] as const

/**
 * Stores the round-trip fixture, which writes every column with a value, for two companies,
 * through the models, then soft-deletes one extra row of each soft-deletable table and returns the
 * ids of the deleted rows. Every write runs in a transaction that is always rolled back.
 */
async function withStoredFixture(
  read: (trx: TransactionClientContract, deleted: Set<string>) => Promise<void>
) {
  const { data, updates } = buildFixture()
  const deleted = new Set<string>()
  for (const key of softDeleted) {
    const row = { ...data[key].find((candidate) => candidate.companyId === 'a-studio')! }
    row.id = `${String(row.id)}-deleted`
    data[key].push(row)
    deleted.add(row.id as string)
  }
  const trx = await db.transaction()
  try {
    for (const key of KEYS) {
      for (const row of data[key]) {
        await productModels[key].create(rowAttributes(productModels[key], row), { client: trx })
      }
    }
    for (const { key, row } of updates) {
      const stored: LucidRow = await findStored(key, row, trx)
      await stored.merge(rowAttributes(productModels[key], row)).save()
    }
    for (const key of softDeleted) {
      await trx
        .from(tables[key])
        .whereIn('id', [...deleted])
        .update({ deleted_at: '2026-11-25 10:11:12' })
    }
    await read(trx, deleted)
  } finally {
    await trx.rollback()
  }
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

/** Counts the rows hydrated as model instances and the listeners left on `trx` while `read` runs. */
async function countModelWork(trx: TransactionClientContract, read: () => Promise<unknown>) {
  let hydrated = 0
  const models = Object.values(productModels) as LucidModel[]
  for (const model of models) {
    const create = model.$createFromAdapterResult
    model.$createFromAdapterResult = function (...input: Parameters<typeof create>) {
      hydrated++
      return create.apply(this, input)
    } as typeof create
  }
  const listeners = () => trx.listenerCount('commit') + trx.listenerCount('rollback')
  const before = listeners()
  try {
    await read()
  } finally {
    for (const model of models) {
      delete (model as Partial<Pick<LucidModel, '$createFromAdapterResult'>>)
        .$createFromAdapterResult
    }
  }
  return { hydrated, listeners: listeners() - before }
}

test.group('state rows read without models', (group) => {
  group.setup(() => freshDatabase())

  test('a state read equals the same rows read through models, for each company and role', async ({
    assert,
  }) => {
    await withStoredFixture(async (trx, deleted) => {
      for (const companyId of ['a-studio', 'a-loft']) {
        const read = await stateRepository.readStateWithClient(trx, companyId, true)
        const modelled = await readThroughModels(trx, companyId)
        // Byte-for-byte: the same keys, values and key order as the hydrated serialisation.
        assert.equal(JSON.stringify(read), JSON.stringify(modelled), companyId)
        assert.deepEqual(read, modelled, companyId)
        for (const key of KEYS) {
          for (const row of read[key] as unknown as Row[]) {
            assert.equal(key === 'companies' ? row.id : row.companyId, companyId, key)
            assert.isFalse(deleted.has(row.id as string), `${key} ${String(row.id)}`)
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

  test('the fixture covers every column kind the read converts', async ({ assert }) => {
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
        const rows = await trx.from(tables[key]).whereIn('id', [...deleted])
        assert.lengthOf(rows, 1, key)
        assert.isNotNull(rows[0].deleted_at, key)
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

  test('a read builds no model instance and leaves no transaction listener', async ({ assert }) => {
    await withStoredFixture(async (trx) => {
      let read: AppData | undefined
      const full = await countModelWork(trx, async () => {
        read = await stateRepository.readStateWithClient(trx, 'a-studio', true)
      })
      assert.deepEqual(full, { hydrated: 0, listeners: 0 })
      const scoped = await countModelWork(trx, () =>
        stateRepository.readMutationStateWithClient(trx, 'a-studio', {
          allocationIds: [],
          resourceIds: [read!.resources[0]!.id],
          timeOffIds: [],
        })
      )
      assert.deepEqual(scoped, { hydrated: 0, listeners: 0 })
      // The same rows as models register two listeners each, so the count would show them.
      const modelled = await countModelWork(trx, () => readThroughModels(trx, 'a-studio'))
      assert.isAbove(modelled.hydrated, 0)
      assert.equal(modelled.listeners, modelled.hydrated * 2)
    })
  })

  test('a query that cannot be built fails the read and leaves no read without a handler', async ({
    assert,
  }) => {
    await freshDatabase()
    const unhandled: unknown[] = []
    const record = (reason: unknown) => unhandled.push(reason)
    const originalQuery = Company.query
    process.on('unhandledRejection', record)
    Company.query = (() => {
      throw new Error('company query refused')
    }) as typeof Company.query
    try {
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
    } finally {
      Company.query = originalQuery
      process.off('unhandledRejection', record)
    }
  })
})
