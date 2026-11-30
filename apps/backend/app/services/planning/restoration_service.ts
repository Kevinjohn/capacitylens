import { randomUUID } from 'node:crypto'
import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import {
  assertAllocationRefs,
  assertDateRange,
  assertResourceExists,
  assertScopedRefs,
} from '@capacitylens/shared/domain/mutations'
import { assertAllocationPlacement } from '@capacitylens/shared/domain/placement'
import { DomainError } from '@capacitylens/shared/domain/errors'
import { normalizeCompanyWorkingDays } from '@capacitylens/shared/lib/workingWeek'
import type { Allocation, AppData } from '@capacitylens/shared/types/entities'
import DeletedBatch from '#models/deleted_batch'
import { parseAffectedRows } from '#services/models/affected_rows'
import { RetainedRowService, type RetainedTable } from '#services/planning/retained_row_service'
import { companyRows, productModels } from '#services/models/product_models'
import { rowAttributes } from '#services/models/row_attributes'
import { transformRow } from '#transformers/row_transformer'
import { createServerRevision } from '#services/planning/server_timestamp'
import { asRecord, requireExistingRow } from '#services/planning/writer'
import type { PlanningChangeSet } from '#services/planning/planning_change_set'
import ValidationRefusalException from '#exceptions/validation_refusal_exception'
import PlanningAuthorizationException from '#exceptions/planning_authorization_exception'
import PlanningConflictException from '#exceptions/planning_conflict_exception'

/** The identities that bind a restoration group to one actor's native session and mutation. */
export interface RestorationIdentity {
  actorId: string
  sessionId: number
  mutationId: string
}

type RetainedRow = InstanceType<(typeof productModels)[RetainedTable]>
type SavedRow = { kind: 'row' }
type SavedLink = { kind: 'link'; parentId: string }

function refuseRestorationConflict(): never {
  throw new PlanningConflictException('The deleted records can no longer be restored.')
}

/** Maps expected domain refusals to a restoration conflict while surfacing implementation faults. */
function assertRestorationCandidate(assertion: () => void) {
  try {
    assertion()
  } catch (error) {
    if (error instanceof DomainError) refuseRestorationConflict()
    throw error
  }
}

/** The distinct ids of each table the entries name, in first-seen order. */
function groupIdsByTable(entries: ReadonlyArray<{ entity: RetainedTable; id: string }>) {
  const byTable = new Map<RetainedTable, Set<string>>()
  for (const { entity, id } of entries) {
    const ids = byTable.get(entity) ?? new Set<string>()
    ids.add(id)
    byTable.set(entity, ids)
  }
  return [...byTable].map(([entity, ids]) => [entity, [...ids]] as const)
}

/** Restoration groups, kept in the caller's transaction. */
@inject()
export class RestorationService {
  #retainedRows: RetainedRowService

  constructor(retainedRows: RetainedRowService) {
    this.#retainedRows = retainedRows
  }

  /** Saves expected row identities and surviving-child links, then retains the deleted rows. */
  async deleteRows(
    changes: PlanningChangeSet,
    table: RetainedTable,
    ids: string[],
    now = new Date().toISOString()
  ) {
    const { trx, data, companyId, identity } = changes
    const rows = ids.map((id) => requireExistingRow(data, table, id))
    const groupId = randomUUID()
    await DeletedBatch.create(
      rowAttributes(DeletedBatch, {
        id: groupId,
        companyId,
        actorId: identity.actorId,
        accountSessionId: identity.sessionId,
        mutationId: identity.mutationId,
        createdAt: now,
        consumedAt: null,
      }),
      { client: trx }
    )
    const links = rows.flatMap<{
      entity: 'activities' | 'resources'
      rowId: string
      parentId: string
    }>((row) =>
      table === 'phases'
        ? data.activities
            .filter((child) => child.phaseId === row.id)
            .map((child) => ({ entity: 'activities', rowId: child.id, parentId: row.id }))
        : table === 'disciplines'
          ? data.resources
              .filter((child) => child.disciplineId === row.id)
              .map((child) => ({ entity: 'resources', rowId: child.id, parentId: row.id }))
          : []
    )
    const saved = [
      ...rows.map((row) => ({
        deleted_batch_id: groupId,
        entity: table,
        row_id: row.id,
        payload_json: JSON.stringify({ kind: 'row' } satisfies SavedRow),
      })),
      ...links.map((link) => ({
        deleted_batch_id: groupId,
        entity: link.entity,
        row_id: link.rowId,
        payload_json: JSON.stringify({ kind: 'link', parentId: link.parentId } satisfies SavedLink),
      })),
    ]
    // SQLite bounds compound inserts and variables; all slices remain in the caller's transaction.
    // Restoration bookkeeping, not a product row.
    for (let start = 0; start < saved.length; start += 500) {
      await trx.table('deleted_rows').multiInsert(saved.slice(start, start + 500))
    }
    // Detaches each deleted parent's surviving children; every child must still name that parent.
    const childEntity = table === 'phases' ? 'activities' : 'resources'
    const column = table === 'phases' ? 'phase_id' : 'discipline_id'
    for (const row of rows) {
      const childIds = links.filter((link) => link.parentId === row.id).map((link) => link.rowId)
      for (let start = 0; start < childIds.length; start += 500) {
        const selected = childIds.slice(start, start + 500)
        const detached = await companyRows(childEntity, companyId, trx)
          .where(column, row.id)
          .whereIn('id', selected)
          .update({ [column]: null })
        if (parseAffectedRows(detached) !== selected.length) refuseRestorationConflict()
      }
    }
    for (const link of links) {
      const child = requireExistingRow(data, link.entity, link.rowId)
      changes.update(
        link.entity,
        child,
        'phaseId' in child ? { phaseId: null } : { disciplineId: null }
      )
    }
    for (let start = 0; start < ids.length; start += 500) {
      const selected = ids.slice(start, start + 500)
      // Only live rows load, so a row already deleted or missing refuses the whole deletion.
      const live = await this.#retainedRows
        .buildRetainedQuery(trx, companyId, table)
        .whereIn('id', selected)
      if (live.length !== selected.length) refuseRestorationConflict()
      // Marks each row deleted in its group in one statement; their entries are recorded below.
      for (const row of live) {
        row.deletedBatchId = groupId
        await row.delete()
      }
    }
    // A deleted retained row is not part of the snapshot, so it leaves `data`.
    changes.remove(table, ids)
    return groupId
  }

  /** Consumes the caller's group once, restoring parents before selectively relinking survivors. */
  async restoreGroup(changes: PlanningChangeSet, groupId: string, now = new Date().toISOString()) {
    const { trx, data, companyId, identity } = changes
    const owner = {
      id: groupId,
      company_id: companyId,
      actor_id: identity.actorId,
      account_session_id: identity.sessionId,
    }
    // Lucid types the update result as rows; SQLite reports the affected count. Restoration
    // bookkeeping, not a product row.
    const consumed = Number(
      await trx
        .from('deleted_batches')
        .where(owner)
        .whereNull('consumed_at')
        .update({ consumed_at: now })
    )
    if (consumed === 0) {
      if (await trx.from('deleted_batches').where(owner).select('id').first()) {
        throw new PlanningConflictException('This deletion has already been restored.')
      }
      const origin = await trx
        .from('planning_mutations')
        .where({
          company_id: companyId,
          actor_id: identity.actorId,
          origin_session_id: identity.sessionId,
          restoration_group_id: groupId,
        })
        .select('mutation_id')
        .first()
      if (origin) {
        throw new PlanningConflictException('This deletion can no longer be restored.')
      }
      throw new PlanningAuthorizationException()
    }
    const saved = await trx
      .from('deleted_rows')
      .where({ deleted_batch_id: groupId })
      .select('entity', 'row_id', 'payload_json')
    const entries: Array<{ entity: RetainedTable; id: string }> = []
    const links: Array<{ entity: 'activities' | 'resources'; rowId: string; parentId: string }> = []
    for (const item of saved) {
      const payload = JSON.parse(String(item.payload_json)) as SavedRow | SavedLink
      if (payload.kind === 'row') {
        const entity = item.entity as RetainedTable
        if (!this.#retainedRows.isRetainedTable(entity)) refuseRestorationConflict()
        entries.push({ entity, id: String(item.row_id) })
      } else {
        links.push({
          entity: item.entity as 'activities' | 'resources',
          rowId: String(item.row_id),
          parentId: payload.parentId,
        })
      }
    }
    const trashed = await this.#readTrashedRows(trx, companyId, groupId, entries)
    const rows = entries.map(({ entity, id }) => {
      const stored = trashed.get(entity)?.get(id)
      if (!stored) refuseRestorationConflict()
      // A retained row serializes to the same fields the snapshot reads for its table.
      return { entity, id, row: transformRow(stored) as AppData[RetainedTable][number], stored }
    })
    if (rows.length === 0) refuseRestorationConflict()
    // `data` is the whole company as read in this transaction: a restore is never a scoped read.
    const company = data.companies.find((row) => row.id === companyId)
    const companyWorkingDays = normalizeCompanyWorkingDays(
      company?.workingDays,
      company?.weekStartsOn === 0 ? 0 : 1
    )
    for (const { entity, row } of rows) {
      assertRestorationCandidate(() => {
        if (entity === 'allocations') {
          // The entry's table is allocations, so its row is an allocation.
          const allocation = row as Allocation
          const activity = data.activities.find((item) => item.id === allocation.activityId)
          if (activity) {
            assertScopedRefs({ data, companyId, key: 'activities', record: { ...activity } })
          }
          assertAllocationRefs({
            data,
            companyId,
            resourceId: allocation.resourceId,
            activityId: allocation.activityId,
            hoursPerDay: allocation.hoursPerDay,
            projectId: allocation.projectId,
          })
          assertDateRange(allocation.startDate, allocation.endDate)
          const resource = data.resources.find((item) => item.id === allocation.resourceId)
          // `assertAllocationRefs` above refused an allocation whose resource is missing.
          if (resource) assertAllocationPlacement({ allocation, resource, companyWorkingDays })
        }
        if (entity === 'phases') {
          assertScopedRefs({ data, companyId, key: 'phases', record: asRecord(row) })
        }
        if (entity === 'timeOff') {
          assertResourceExists({
            data,
            companyId,
            resourceId: String(asRecord(row).resourceId),
          })
        }
      })
    }
    for (const { entity, id, row, stored } of rows) {
      if (row.companyId !== companyId || row.id !== id) refuseRestorationConflict()
      // Loaded above as this group's deleted row; one statement clears its group and deletion.
      stored.deletedBatchId = null
      await stored.restore()
      changes.insert(entity, { ...row })
    }
    // Restored parents are in `data` now, and each relink below updates its child there.
    for (const { entity, rowId, parentId } of links) {
      const field = entity === 'activities' ? 'phaseId' : 'disciplineId'
      const child = data[entity].find((row) => row.id === rowId)
      const parent = data[entity === 'activities' ? 'phases' : 'disciplines'].find(
        (row) => row.id === parentId
      )
      const linked = child && ('phaseId' in child ? child.phaseId : child.disciplineId)
      if (!child || !parent || linked !== null) {
        refuseRestorationConflict()
      }
      const candidate = { ...child, [field]: parentId }
      assertRestorationCandidate(() => {
        assertScopedRefs({ data, companyId, key: entity, record: candidate, existing: child })
      })
      const updatedAt = createServerRevision(child.updatedAt)
      // The snapshot, read in this transaction, holds the child live and unlinked.
      const relinked = await companyRows(entity, companyId, trx).where('id', rowId).first()
      if (!relinked) refuseRestorationConflict()
      await relinked.merge(rowAttributes(productModels[entity], { ...candidate, updatedAt })).save()
      changes.update(entity, child, { [field]: parentId, updatedAt })
    }
  }

  /**
   * This group's deleted rows, by table and id, read in one query per table and slice of ids.
   * SQLite bounds the variables one statement may bind, so each query names at most 500 ids.
   */
  async #readTrashedRows(
    trx: TransactionClientContract,
    companyId: string,
    groupId: string,
    entries: ReadonlyArray<{ entity: RetainedTable; id: string }>
  ) {
    const trashed = new Map<RetainedTable, Map<string, RetainedRow>>()
    for (const [entity, ids] of groupIdsByTable(entries)) {
      const byId = new Map<string, RetainedRow>()
      for (let start = 0; start < ids.length; start += 500) {
        const found = await this.#retainedRows
          .buildRetainedQuery(trx, companyId, entity)
          .onlyTrashed()
          .whereIn('id', ids.slice(start, start + 500))
          .where('deleted_batch_id', groupId)
        for (const row of found) byId.set(row.id, row)
      }
      trashed.set(entity, byId)
    }
    return trashed
  }

  /**
   * Lets a create reuse the id of a row this session deleted and can still restore: the retained
   * row is purged first. Any other existing row with that id refuses the create.
   */
  async reclaimRetainedId(changes: PlanningChangeSet, table: RetainedTable, id: string) {
    const { trx, companyId, identity } = changes
    const prior = await trx
      .from(productModels[table].table)
      .select('company_id', 'deleted_at', 'deleted_batch_id')
      .where('id', id)
      .first()
    if (!prior) return
    if (prior.company_id !== companyId || !prior.deleted_at || !prior.deleted_batch_id) {
      throw new ValidationRefusalException('The record already exists.')
    }
    if (
      !(await this.#hasOwnUnconsumedGroup(trx, companyId, String(prior.deleted_batch_id), identity))
    ) {
      throw new ValidationRefusalException('The record already exists.')
    }
    // Purges a row already deleted, which is not in the snapshot; the create that follows records it.
    const purged = await this.#retainedRows
      .buildRetainedQuery(trx, companyId, table)
      .onlyTrashed()
      .where('id', id)
      .where('deleted_batch_id', String(prior.deleted_batch_id))
      .forceDelete()
    if (purged !== 1) {
      throw new ValidationRefusalException('The record already exists.')
    }
  }

  /** Whether the caller's own session holds the unconsumed group that retained a row. */
  async #hasOwnUnconsumedGroup(
    trx: TransactionClientContract,
    companyId: string,
    groupId: string,
    identity: Pick<RestorationIdentity, 'actorId' | 'sessionId'>
  ) {
    const group = await trx
      .from('deleted_batches')
      .where({
        id: groupId,
        company_id: companyId,
        actor_id: identity.actorId,
        account_session_id: identity.sessionId,
      })
      .whereNull('consumed_at')
      .select('id')
      .first()
    return Boolean(group)
  }

  /** Ends every restoration group the company holds; their saved rows are deleted with them. */
  async discardRestorationGroups(trx: TransactionClientContract, companyId: string) {
    // Restoration bookkeeping, not a product row.
    await trx.from('deleted_batches').where('company_id', companyId).delete()
  }

  /**
   * Counts deleted records across every pending company group whose sign-in is still live;
   * surviving-child links are not items. An expired sign-in's groups wait only for pruning.
   */
  async countRestorableItems(
    trx: TransactionClientContract,
    companyId: string,
    now = new Date().toISOString()
  ) {
    const markers = await trx
      .from('deleted_rows')
      .join('deleted_batches', 'deleted_batches.id', 'deleted_rows.deleted_batch_id')
      .join('account_sessions', 'account_sessions.id', 'deleted_batches.account_session_id')
      .where('deleted_batches.company_id', companyId)
      .whereNull('deleted_batches.consumed_at')
      .where('account_sessions.expires_at', '>', now)
      .whereRaw("json_extract(deleted_rows.payload_json, '$.kind') = ?", ['row'])
      .select('deleted_rows.entity', 'deleted_rows.row_id', 'deleted_rows.deleted_batch_id')
    const entries = markers
      .filter((marker) => this.#retainedRows.isRetainedTable(marker.entity))
      .map((marker) => ({
        entity: marker.entity as RetainedTable,
        id: String(marker.row_id),
        groupId: String(marker.deleted_batch_id),
      }))
    const retained = new Map<RetainedTable, Set<string>>()
    for (const [entity, ids] of groupIdsByTable(entries)) {
      const pairs = new Set<string>()
      for (let start = 0; start < ids.length; start += 500) {
        const found = await this.#retainedRows
          .buildRetainedQuery(trx, companyId, entity)
          .onlyTrashed()
          .whereIn('id', ids.slice(start, start + 500))
          .select('id', 'deleted_batch_id')
        for (const row of found) pairs.add(`${row.id}\u0000${row.deletedBatchId}`)
      }
      retained.set(entity, pairs)
    }
    // A marker counts while its row is still retained, deleted, in the marker's own group.
    return entries.filter(({ entity, id, groupId }) =>
      retained.get(entity)?.has(`${id}\u0000${groupId}`)
    ).length
  }
}
