import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { AppData, AppDataKey } from '@capacitylens/shared/types/entities'
import type { RestorationIdentity } from '#services/planning/restoration_service'
import type { WrittenRow } from '#services/planning/writer'

/**
 * What one planning intent changes in its transaction: the company snapshot it writes against, the
 * actor it writes as, and every row it wrote with its before and after image. The snapshot is the
 * caller's mutable copy; the caller keeps its own before-image.
 */
export class PlanningChangeSet {
  readonly trx: TransactionClientContract
  readonly companyId: string
  /** The whole company, or for a single-entity intent the rows `resolveMutationScope` names. */
  readonly data: AppData
  readonly identity: RestorationIdentity
  /** One entry per row the intent wrote, in write order. */
  readonly written: WrittenRow[] = []

  constructor(options: {
    trx: TransactionClientContract
    companyId: string
    data: AppData
    identity: RestorationIdentity
  }) {
    this.trx = options.trx
    this.companyId = options.companyId
    this.data = options.data
    this.identity = options.identity
  }

  /** Adds a stored row to the snapshot and records it as inserted. */
  insert<K extends AppDataKey>(table: K, row: AppData[K][number]) {
    const rows: AppData[K][number][] = this.data[table]
    rows.push(row)
    this.written.push({ entity: table, id: row.id, before: null, after: { ...row } })
  }

  /** Applies stored changes to a snapshot row and records its before and after image. */
  update<K extends AppDataKey>(table: K, existing: AppData[K][number], changes: object) {
    const before = { ...existing }
    Object.assign(existing, changes)
    this.written.push({ entity: table, id: existing.id, before, after: { ...existing } })
  }

  /** Removes stored rows from the snapshot and records each as removed. */
  remove<K extends AppDataKey>(table: K, ids: Iterable<string>) {
    const removed = new Set(ids)
    const rows: AppData[K][number][] = this.data[table]
    for (const row of rows.filter((item) => removed.has(item.id))) {
      this.written.push({ entity: table, id: row.id, before: { ...row }, after: null })
    }
    const remaining = rows.filter((row) => !removed.has(row.id))
    rows.splice(0, rows.length, ...remaining)
  }
}
