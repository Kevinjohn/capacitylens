import {
  archive,
  canRestore,
  resolveLifecycleStatus,
  restore,
} from '@capacitylens/shared/domain/lifecycle'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type {
  AppData,
  AppDataKey,
  Client,
  ScopedEntityKey,
} from '@capacitylens/shared/types/entities'
import type { LucidModel, LucidRow } from '@adonisjs/lucid/types/model'
import { parseAffectedRows } from '#services/models/affected_rows'
import { companyRows, productModels } from '#services/models/product_models'
import { rowAttributes } from '#services/models/row_attributes'
import { createServerRevision } from '#services/planning/server_timestamp'
import { requireExistingRow, requireExistingRows } from '#services/planning/writer'
import type { PlanningChangeSet } from '#services/planning/planning_change_set'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'
import PlanningConflictException from '#exceptions/planning_conflict_exception'
import RecordChangedException from '#exceptions/record_changed_exception'
import NoChangeException from '#exceptions/no_change_exception'

type LifecycleTable = Extract<AppDataKey, 'clients' | 'projects' | 'resources' | 'activities'>
export type DeletableTable = Extract<
  ScopedEntityKey,
  'allocations' | 'timeOff' | 'closures' | 'phases' | 'disciplines'
>

/** Planning row writes in the caller's transaction. */
export class PlanningWriterService {
  /**
   * The model row for a product row the company snapshot holds, bound to the caller's transaction.
   * The snapshot was read in this transaction and follows each write, so it is the stored row, and
   * `merge(...).save()` writes the changed columns without reading the row again.
   */
  snapshotRow(model: LucidModel, row: object, trx: TransactionClientContract): LucidRow {
    const stored = new model()
    stored.fill(rowAttributes(model, row))
    // What Lucid does for a fetched row: these attributes are the stored state, not a new row.
    stored.$hydrateOriginals()
    stored.$isPersisted = true
    stored.$isLocal = false
    return stored.useTransaction(trx)
  }

  /**
   * Persists one prepared row in the caller's transaction and applies it to the unprojected company
   * snapshot, so later compound entries validate against it. `writeEntity` prepares the row.
   */
  async writeRow<K extends ScopedEntityKey>({
    changes,
    table,
    row,
    existing,
  }: {
    changes: PlanningChangeSet
    table: K
    row: AppData[K][number]
    existing: AppData[K][number] | undefined
  }): Promise<AppData[K][number]> {
    const Model: LucidModel = productModels[table]
    if (existing) {
      await this.snapshotRow(Model, existing, changes.trx).merge(rowAttributes(Model, row)).save()
      changes.update(table, existing, row)
    } else {
      await Model.create(rowAttributes(Model, row), { client: changes.trx })
      changes.insert(table, row)
    }
    return row
  }

  /**
   * Archives or restores one lifecycle row of the snapshot. The built-in Internal client never
   * changes state, and a restore refuses a row that is not archived.
   */
  async transitionLifecycle(
    changes: PlanningChangeSet,
    table: LifecycleTable,
    id: string,
    action: 'archive' | 'restore',
    expectedUpdatedAt?: string
  ) {
    const current = requireExistingRow(changes.data, table, id)
    if (expectedUpdatedAt !== undefined && current.updatedAt !== expectedUpdatedAt) {
      throw new RecordChangedException()
    }
    // Checking the table does not narrow the row, but a clients row is a Client.
    if (table === 'clients' && (current as Client).builtin === true) {
      throw new PlanningConflictException(
        `The built-in Internal client cannot be ${action === 'archive' ? 'archived' : 'restored'}.`
      )
    }
    const now = createServerRevision(current.updatedAt, Date.now())
    let next: Record<string, unknown>
    if (action === 'archive') {
      next = {
        ...archive(current, now),
        updatedAt: now,
      }
    } else {
      if (!canRestore(current)) {
        if (resolveLifecycleStatus(current) === 'active') {
          throw new NoChangeException('The record is already active.')
        }
        throw new ValidationRefusalException('The record is not archived and cannot be restored.')
      }
      next = {
        ...restore(current),
        updatedAt: now,
      }
    }
    const Model = productModels[table]
    await this.snapshotRow(Model, current, changes.trx).merge(rowAttributes(Model, next)).save()
    changes.update(table, current, next)
  }

  /**
   * Hard-deletes the named rows in the caller's transaction after detaching any surviving children
   * that reference deleted phases or disciplines. `expected` is the one row's `updatedAt`, or one for
   * every row by id; a row that has moved on, or that the ids leave out, refuses the whole delete.
   */
  async deleteRows(
    changes: PlanningChangeSet,
    table: DeletableTable,
    ids: string[],
    expected?: string | Readonly<Record<string, string>>
  ) {
    const { trx, data, companyId } = changes
    const rows = requireExistingRows(data, table, ids)
    const hasMovedOn =
      typeof expected === 'string'
        ? rows[0]?.updatedAt !== expected
        : expected !== undefined && rows.some((row) => row.updatedAt !== expected[row.id])
    if (hasMovedOn) throw new RecordChangedException()
    if (table === 'phases' || table === 'disciplines') {
      const childEntity = table === 'phases' ? 'activities' : 'resources'
      const column = table === 'phases' ? 'phase_id' : 'discipline_id'
      for (const row of rows) {
        const children =
          table === 'phases'
            ? data.activities.filter((child) => child.phaseId === row.id)
            : data.resources.filter((child) => child.disciplineId === row.id)
        for (const child of children) {
          const currentChild = requireExistingRow(data, childEntity, child.id)
          const updatedAt = createServerRevision(currentChild.updatedAt, Date.now())
          const detached = await companyRows(childEntity, companyId, trx)
            .where(column, row.id)
            .where('id', currentChild.id)
            .update({ [column]: null, updated_at: updatedAt })
          if (parseAffectedRows(detached) !== 1) {
            throw new PlanningConflictException('The related records changed before deletion.')
          }
          changes.update(
            childEntity,
            currentChild,
            'phaseId' in currentChild
              ? { phaseId: null, updatedAt }
              : { disciplineId: null, updatedAt }
          )
        }
      }
    }
    for (let start = 0; start < ids.length; start += 500) {
      const selected = ids.slice(start, start + 500)
      const deleted = await companyRows(table, companyId, trx).whereIn('id', selected).delete()
      if (parseAffectedRows(deleted) !== selected.length) {
        throw new PlanningConflictException('The records changed before deletion.')
      }
    }
    changes.remove(table, ids)
  }
}
