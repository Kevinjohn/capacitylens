import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { LucidModel } from '@adonisjs/lucid/types/model'
import type { AppDataKey } from '@capacitylens/shared/types/entities'
import { productModels } from '#services/models/product_models'
import { rowAttributes } from '#services/models/row_attributes'

/** Product rows by table; a table left out has no rows. */
export type ProductRows = Partial<Record<AppDataKey, readonly object[]>>

/** Inserts built product rows: seed, demo and example data. */
export class ProductRowService {
  /** Insert each table's rows through its model, one table after another in `order`. */
  async insertRows(
    trx: TransactionClientContract,
    order: readonly AppDataKey[],
    rows: ProductRows
  ) {
    for (const key of order) {
      const Model: LucidModel = productModels[key]
      await Model.createMany(
        (rows[key] ?? []).map((row) => rowAttributes(Model, row)),
        { client: trx }
      )
    }
  }
}
