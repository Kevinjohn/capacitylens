import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { AppDataKey } from '@capacitylens/shared/types/entities'
import { productModels } from '#services/models/product_models'

/** Planning tables whose deletion lifecycle retains rows for restoration. */
export type RetainedTable = Extract<
  AppDataKey,
  'allocations' | 'timeOff' | 'closures' | 'phases' | 'disciplines'
>

// A record, not a list, so a table added to RetainedTable fails the type-check until it is listed.
const RETAINED_TABLE_KEYS = {
  allocations: true,
  timeOff: true,
  closures: true,
  phases: true,
  disciplines: true,
} satisfies Record<RetainedTable, true>

const RETAINED_TABLES: ReadonlySet<AppDataKey> = new Set(
  Object.keys(RETAINED_TABLE_KEYS) as RetainedTable[]
)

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
