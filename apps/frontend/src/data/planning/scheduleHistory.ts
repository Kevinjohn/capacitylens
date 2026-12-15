import type { PlanningIntent, PlanningMutationSuccess } from '@/api/planningContracts'
import type { Allocation, AppData, TimeOff } from '@capacitylens/shared/types/entities'

/** Maximum number of recent schedule actions kept in client-side undo history. */
export const MAX_SCHEDULE_HISTORY = 10

/** Availability of client-side schedule undo and redo for the active company. */
export interface ScheduleHistoryState {
  canUndo: boolean
  canRedo: boolean
}

/** One reversible schedule step expressed purely as standard planning intents. */
export interface ScheduleHistoryEntry {
  readonly undo: readonly PlanningIntent[]
  readonly redo: readonly PlanningIntent[]
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Reuses a deleted row's UUID when recreating it on Undo, or mints a fresh UUID for legacy or
 * example rows whose IDs are short strings (which the `create` validator rejects).
 */
function resolveRestoreId(id: string): string {
  return UUID_RE.test(id) ? id : crypto.randomUUID()
}

function toAllocationCreate(row: Allocation, id = row.id): PlanningIntent {
  return {
    operation: 'allocation.create',
    allocation: {
      id,
      resourceId: row.resourceId,
      activityId: row.activityId,
      projectId: row.projectId,
      startDate: row.startDate,
      endDate: row.endDate,
      hoursPerDay: row.hoursPerDay,
      status: row.status,
      note: row.note,
      task: row.task,
      ignoreWorkingDays: row.ignoreWorkingDays,
    },
  }
}

function toTimeOffCreate(row: TimeOff, id = row.id): PlanningIntent {
  return {
    operation: 'timeOff.create',
    timeOff: {
      id,
      resourceId: row.resourceId,
      startDate: row.startDate,
      endDate: row.endDate,
      type: row.type,
      note: row.note,
    },
  }
}

function listUpsertedRows<K extends 'allocations' | 'timeOff'>(
  receipt: PlanningMutationSuccess,
  entity: K
): AppData[K] {
  const rows: AppData[K] = []
  for (const upsert of receipt.changes.upserts) {
    if (upsert.entity === entity) {
      rows.push(upsert.row as never)
    }
  }
  return rows
}

function listRemovedIds(
  receipt: PlanningMutationSuccess,
  entity: 'allocations' | 'timeOff'
): string[] {
  return receipt.changes.removed.filter((entry) => entry.entity === entity).map((entry) => entry.id)
}

/**
 * Builds the reversible undo/redo intents for a committed schedule mutation, or returns `null` for
 * non-schedule intents (catalogue, resources, closures, settings) which are not kept in the
 * lightweight schedule undo stack.
 */
export function buildScheduleHistoryEntry(
  intent: PlanningIntent,
  beforeData: AppData,
  afterData: AppData,
  receipt: PlanningMutationSuccess
): ScheduleHistoryEntry | null {
  switch (intent.operation) {
    case 'allocation.create': {
      const created =
        afterData.allocations.find((row) => row.id === intent.allocation.id) ??
        listUpsertedRows(receipt, 'allocations')[0]
      if (!created) return null
      return {
        undo: [{ operation: 'allocation.delete', id: created.id }],
        redo: [toAllocationCreate(created)],
      }
    }
    case 'allocation.duplicate': {
      const created =
        afterData.allocations.find((row) => row.id === intent.occurrence.id) ??
        listUpsertedRows(receipt, 'allocations')[0]
      if (!created) return null
      return {
        undo: [{ operation: 'allocation.delete', id: created.id }],
        redo: [toAllocationCreate(created)],
      }
    }
    case 'allocation.createGroup': {
      const created = listUpsertedRows(receipt, 'allocations')
      if (created.length === 0) return null
      return {
        undo: [{ operation: 'allocation.deleteGroup', ids: created.map((row) => row.id) }],
        redo: [intent],
      }
    }
    case 'allocation.update': {
      const previous = beforeData.allocations.find((row) => row.id === intent.id)
      if (!previous) return null
      const revertChanges: Record<string, unknown> = {}
      for (const key of Object.keys(intent.changes)) {
        revertChanges[key] = Reflect.get(previous, key)
      }
      if (Object.keys(revertChanges).length === 0) return null
      return {
        undo: [
          {
            operation: 'allocation.update',
            id: intent.id,
            changes: revertChanges,
          },
        ],
        redo: [intent],
      }
    }
    case 'allocation.reassign': {
      const previous = beforeData.allocations.find((row) => row.id === intent.id)
      const updated = afterData.allocations.find((row) => row.id === intent.id)
      if (!previous || !updated) return null
      return {
        undo: [
          {
            operation: 'allocation.update',
            id: intent.id,
            changes: {
              resourceId: previous.resourceId,
              startDate: previous.startDate,
              endDate: previous.endDate,
              hoursPerDay: previous.hoursPerDay,
            },
          },
        ],
        redo: [
          {
            operation: 'allocation.update',
            id: intent.id,
            changes: {
              resourceId: updated.resourceId,
              startDate: updated.startDate,
              endDate: updated.endDate,
              hoursPerDay: updated.hoursPerDay,
            },
          },
        ],
      }
    }
    case 'allocation.delete': {
      const removedIds = listRemovedIds(receipt, 'allocations')
      const ids = removedIds.length > 0 ? removedIds : [intent.id]
      const removed = ids
        .map((id) => beforeData.allocations.find((row) => row.id === id))
        .filter((row): row is Allocation => row !== undefined)
      const [onlyRemoved] = removed
      if (!onlyRemoved) return null
      const restored = removed.map((row) => ({ row, id: resolveRestoreId(row.id) }))
      const [onlyRestored] = restored
      if (!onlyRestored) return null
      return {
        undo: restored.map(({ row, id }) => toAllocationCreate(row, id)),
        redo:
          restored.length === 1
            ? [{ operation: 'allocation.delete', id: onlyRestored.id }]
            : [{ operation: 'allocation.deleteGroup', ids: restored.map(({ id }) => id) }],
      }
    }
    case 'allocation.deleteGroup': {
      const removed = intent.ids
        .map((id) => beforeData.allocations.find((row) => row.id === id))
        .filter((row): row is Allocation => row !== undefined)
      if (removed.length === 0) return null
      const restored = removed.map((row) => ({ row, id: resolveRestoreId(row.id) }))
      return {
        undo: restored.map(({ row, id }) => toAllocationCreate(row, id)),
        redo: [{ operation: 'allocation.deleteGroup', ids: restored.map(({ id }) => id) }],
      }
    }
    case 'timeOff.create': {
      const created =
        afterData.timeOff.find((row) => row.id === intent.timeOff.id) ??
        listUpsertedRows(receipt, 'timeOff')[0]
      if (!created) return null
      return {
        undo: [{ operation: 'timeOff.delete', id: created.id }],
        redo: [toTimeOffCreate(created)],
      }
    }
    case 'timeOff.repeat': {
      const created = listUpsertedRows(receipt, 'timeOff')
      if (created.length === 0) return null
      return {
        undo: [{ operation: 'timeOff.deleteGroup', ids: created.map((row) => row.id) }],
        redo: [intent],
      }
    }
    case 'timeOff.update': {
      const previous = beforeData.timeOff.find((row) => row.id === intent.id)
      if (!previous) return null
      const revertChanges: Record<string, unknown> = {}
      for (const key of Object.keys(intent.changes)) {
        revertChanges[key] = Reflect.get(previous, key)
      }
      if (Object.keys(revertChanges).length === 0) return null
      return {
        undo: [
          {
            operation: 'timeOff.update',
            id: intent.id,
            changes: revertChanges,
          },
        ],
        redo: [intent],
      }
    }
    case 'timeOff.delete': {
      const removed = beforeData.timeOff.find((row) => row.id === intent.id)
      if (!removed) return null
      const restoredId = resolveRestoreId(removed.id)
      return {
        undo: [toTimeOffCreate(removed, restoredId)],
        redo: [{ operation: 'timeOff.delete', id: restoredId }],
      }
    }
    case 'timeOff.deleteGroup': {
      const removed = intent.ids
        .map((id) => beforeData.timeOff.find((row) => row.id === id))
        .filter((row): row is TimeOff => row !== undefined)
      if (removed.length === 0) return null
      const restored = removed.map((row) => ({ row, id: resolveRestoreId(row.id) }))
      return {
        undo: restored.map(({ row, id }) => toTimeOffCreate(row, id)),
        redo: [{ operation: 'timeOff.deleteGroup', ids: restored.map(({ id }) => id) }],
      }
    }
    case 'catalogue.create':
    case 'catalogue.update':
    case 'catalogue.archive':
    case 'catalogue.restore':
    case 'catalogue.delete':
    case 'resource.create':
    case 'resource.update':
    case 'resource.archive':
    case 'resource.restore':
    case 'closure.create':
    case 'closure.update':
    case 'closure.delete':
    case 'settings.update':
      return null
  }
}

export const EMPTY_SCHEDULE_HISTORY: ScheduleHistoryState = Object.freeze({
  canUndo: false,
  canRedo: false,
})

/** Bounded in-memory undo/redo stack for recent schedule edits (cleared on reload or company switch). */
export function createScheduleHistory(maxEntries = MAX_SCHEDULE_HISTORY) {
  let past: ScheduleHistoryEntry[] = []
  let future: ScheduleHistoryEntry[] = []

  const snapshot = (): ScheduleHistoryState => ({
    canUndo: past.length > 0,
    canRedo: future.length > 0,
  })

  return {
    snapshot,
    record(entry: ScheduleHistoryEntry): ScheduleHistoryState {
      past = [...past.slice(-(maxEntries - 1)), entry]
      future = []
      return snapshot()
    },
    peek(direction: 'undo' | 'redo'): ScheduleHistoryEntry | undefined {
      return direction === 'undo' ? past.at(-1) : future.at(-1)
    },
    commitStep(
      direction: 'undo' | 'redo',
      updatedEntry?: ScheduleHistoryEntry
    ): ScheduleHistoryState {
      if (direction === 'undo') {
        const entry = past.pop()
        if (entry) future = [...future.slice(-(maxEntries - 1)), updatedEntry ?? entry]
      } else {
        const entry = future.pop()
        if (entry) past = [...past.slice(-(maxEntries - 1)), updatedEntry ?? entry]
      }
      return snapshot()
    },
    clear(): ScheduleHistoryState {
      past = []
      future = []
      return snapshot()
    },
  }
}
