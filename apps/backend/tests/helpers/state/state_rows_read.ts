import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { LucidModel, LucidRow } from '@adonisjs/lucid/types/model'
import type { AppData, AppDataKey } from '@capacitylens/shared/types/entities'
import Company from '#models/company'
import { companyRows, productModels } from '#services/models/product_models'
import { tables } from '#services/models/product_tables'
import { rowAttributes } from '#services/models/row_attributes'
import { transformRow } from '#transformers/row_transformer'
import { insertProductRows } from '#tests/helpers/product_rows'
import { KEYS, type Row, buildFixture, findStored } from '#tests/helpers/state/model_round_trip'

export const softDeleted = ['disciplines', 'phases', 'allocations', 'timeOff', 'closures'] as const
type SoftDeletedKey = (typeof softDeleted)[number]

/** The `deleted_at` value written to each soft-deleted fixture row. */
export const DELETED_AT = '2026-11-25 10:11:12'

/**
 * Stores the round-trip fixture, which writes every column with a value, for two companies,
 * through the model factories, then soft-deletes one extra row of each soft-deletable table and
 * passes `read` the id of each deleted row. Everything runs in one managed transaction; the
 * group's global transaction removes it after the test.
 */
export function withStoredFixture(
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
      await trx.from(tables[key]).where('id', deleted[key]).update({ deleted_at: DELETED_AT })
    }
    await read(trx, deleted)
  })
}

/** The same company slice read through hydrated models and the row transformer. */
export async function readThroughModels(trx: TransactionClientContract, companyId: string) {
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
export function countModelWork(cleanup: (callback: () => void) => void) {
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
