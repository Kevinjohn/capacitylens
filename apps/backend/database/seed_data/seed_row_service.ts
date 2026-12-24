import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import { APP_DATA_WRITE_ORDER } from '@capacitylens/shared/types/entities'
import { seed } from '#database/seed_data/seed'
import { productModels } from '#services/models/product_models'
import { ProductRowService, type ProductRows } from '#services/product_row_service'

/** The development and test seed rows. */
@inject()
export class SeedRowService {
  #productRows: ProductRowService

  constructor(productRows: ProductRowService) {
    this.#productRows = productRows
  }

  /** Add the seed rows without replacing operator data or audit history. */
  async insertSeed() {
    await db.transaction(async (trx) => {
      const data = seed()
      const missing: ProductRows = {}
      for (const key of APP_DATA_WRITE_ORDER) {
        const rows: readonly { id: string }[] = data[key]
        if (rows.length === 0) continue
        // Keep existing rows even when the seed id belongs to another company.
        const stored = await trx
          .from(productModels[key].table)
          .whereIn(
            'id',
            rows.map((row) => row.id)
          )
          .select('id')
        const existing = new Set(stored.map((row) => String(row.id)))
        missing[key] = rows.filter((row) => !existing.has(row.id))
      }
      await this.#productRows.insertRows(trx, APP_DATA_WRITE_ORDER, missing)
    })
  }
}
