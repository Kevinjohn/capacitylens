import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { AppData, AppDataKey } from '@capacitylens/shared/types/entities'
import type { WrittenRow } from '#services/planning/writer'

/** Shallow copy of the top-level entity arrays so row updates replace elements without mutating `before`. */
function shallowCopyAppData(data: AppData): AppData {
  return {
    companies: [...data.companies],
    clients: [...data.clients],
    disciplines: [...data.disciplines],
    projects: [...data.projects],
    phases: [...data.phases],
    resources: [...data.resources],
    activities: [...data.activities],
    allocations: [...data.allocations],
    timeOff: [...data.timeOff],
    closures: [...data.closures],
  }
}

/**
 * What one planning intent changes in its transaction: the company snapshot it writes against and
 * every row it wrote with its before and after image. Updates replace array slots rather than
 * mutating row objects in place, so the caller's `before` snapshot remains untouched without
 * deep-cloning the whole company graph.
 */
export class PlanningChangeSet {
  readonly trx: TransactionClientContract
  readonly companyId: string
  /** The whole company, or for a single-entity intent the rows `resolveMutationScope` names. */
  readonly data: AppData
  /** One entry per row the intent wrote, in write order. */
  readonly written: WrittenRow[] = []

  constructor(options: { trx: TransactionClientContract; companyId: string; data: AppData }) {
    this.trx = options.trx
    this.companyId = options.companyId
    this.data = shallowCopyAppData(options.data)
  }

  /** Adds a stored row to the snapshot and records it as inserted. */
  insert<K extends AppDataKey>(table: K, row: AppData[K][number]) {
    const rows: AppData[K][number][] = this.data[table]
    rows.push(row)
    this.written.push({ entity: table, id: row.id, before: null, after: row })
  }

  /** Applies stored changes to a snapshot row without mutating the prior row object. */
  update<K extends AppDataKey>(table: K, existing: AppData[K][number], changes: object) {
    const updated = { ...existing, ...changes } as AppData[K][number]
    const rows: AppData[K][number][] = this.data[table]
    const index = rows.findIndex((row) => row.id === existing.id)
    if (index !== -1) rows[index] = updated
    this.written.push({ entity: table, id: existing.id, before: existing, after: updated })
  }

  /** Removes stored rows from the snapshot and records each as removed. */
  remove<K extends AppDataKey>(table: K, ids: Iterable<string>) {
    const removed = new Set(ids)
    const rows: AppData[K][number][] = this.data[table]
    for (const row of rows.filter((item) => removed.has(item.id))) {
      this.written.push({ entity: table, id: row.id, before: row, after: null })
    }
    const remaining = rows.filter((row) => !removed.has(row.id))
    rows.splice(0, rows.length, ...remaining)
  }
}
