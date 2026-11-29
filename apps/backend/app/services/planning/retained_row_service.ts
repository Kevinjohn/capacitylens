import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { AppDataKey } from '@capacitylens/shared/types/entities'
import { productModels } from '#services/models/product_models'

/** Planning tables whose deletion lifecycle retains rows for restoration. */
export type RetainedTable = Extract<
  AppDataKey,
  'allocations' | 'timeOff' | 'closures' | 'phases' | 'disciplines'
>

const RETAINED_TABLES: ReadonlySet<AppDataKey> = new Set<RetainedTable>([
  'allocations',
  'timeOff',
  'closures',
  'phases',
  'disciplines',
])

/** Retained planning rows, read and changed in the caller's transaction. */
export class RetainedRowService {
  /** Narrows a product table to one backed by the planning retention lifecycle. */
  isRetainedTable(table: AppDataKey): table is RetainedTable {
    return RETAINED_TABLES.has(table)
  }

  /** Provides a company-scoped lifecycle builder on the caller's transaction. */
  buildRetainedQuery(trx: TransactionClientContract, companyId: string, table: RetainedTable) {
    return productModels[table]
      .query({ client: trx })
      .withScopes((scopes) => scopes.forCompany(companyId))
  }
}
