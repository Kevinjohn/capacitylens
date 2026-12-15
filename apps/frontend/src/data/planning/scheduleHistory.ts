import type { PlanningIntent, PlanningMutationSuccess } from '@/api/planningContracts'
import type { Allocation, AppData, TimeOff } from '@capacitylens/shared/types/entities'

/** Maximum number of recent schedule actions kept in client-side undo history. */
export const MAX_SCHEDULE_HISTORY = 10

/** Availability of client-side schedule undo and redo for the active company. */
export interface ScheduleHistoryState {
  canUndo: boolean
  canRedo: boolean
}

/** One intent step inside an undo or redo action, with optional per-row optimistic concurrency. */
export interface ScheduleHistoryStep {
  readonly intent: PlanningIntent
  readonly expectedUpdatedAt?: string
}

/** One reversible schedule step expressed purely as standard planning intents. */
export interface ScheduleHistoryEntry {
  readonly undo: readonly ScheduleHistoryStep[]
  readonly redo: readonly ScheduleHistoryStep[]
}

/** Built history entry plus any legacy non-UUID ID remappings minted for safe restore. */
export interface BuiltScheduleHistoryEntry {
  readonly entry: ScheduleHistoryEntry
  readonly idRemaps?: ReadonlyArray<readonly [oldId: string, newId: string]>
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Reuses a deleted row's UUID when recreating it on Undo, or mints a fresh UUID for legacy or
 * example rows whose IDs are short strings (which the `create` validator rejects).
 */
function resolveRestoreId(id: string): string {
  return UUID_RE.test(id) ? id : crypto.randomUUID()
}

function stepOf(intent: PlanningIntent, expectedUpdatedAt?: string): ScheduleHistoryStep {
  return expectedUpdatedAt === undefined ? { intent } : { intent, expectedUpdatedAt }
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
      // Keeps a restored occurrence in its repeat series.
      ...(row.seriesId !== null ? { seriesId: row.seriesId } : {}),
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
      // Omit `note` when empty so Editor role restores are never refused by restricted-field rules.
      ...(row.note != null ? { note: row.note } : {}),
    },
  }
}

function listUpsertedAllocations(receipt: PlanningMutationSuccess): Allocation[] {
  const rows: Allocation[] = []
  for (const upsert of receipt.changes.upserts) {
    if (upsert.entity === 'allocations') rows.push(upsert.row)
  }
  return rows
}

function listUpsertedTimeOff(receipt: PlanningMutationSuccess): TimeOff[] {
  const rows: TimeOff[] = []
  for (const upsert of receipt.changes.upserts) {
    if (upsert.entity === 'timeOff') rows.push(upsert.row)
  }
  return rows
}

function listRemovedIds(
  receipt: PlanningMutationSuccess,
  entity: 'allocations' | 'timeOff'
): string[] {
  return receipt.changes.removed.filter((entry) => entry.entity === entity).map((entry) => entry.id)
}

function pickPreviousAllocationFields(
  previous: Allocation,
  changes: Extract<PlanningIntent, { operation: 'allocation.update' }>['changes']
): Extract<PlanningIntent, { operation: 'allocation.update' }>['changes'] {
  const revert: Extract<PlanningIntent, { operation: 'allocation.update' }>['changes'] = {}
  if ('resourceId' in changes) revert.resourceId = previous.resourceId
  if ('activityId' in changes) revert.activityId = previous.activityId
  if ('projectId' in changes) revert.projectId = previous.projectId
  if ('startDate' in changes) revert.startDate = previous.startDate
  if ('endDate' in changes) revert.endDate = previous.endDate
  if ('hoursPerDay' in changes) revert.hoursPerDay = previous.hoursPerDay
  if ('status' in changes) revert.status = previous.status
  if ('note' in changes) revert.note = previous.note
  if ('task' in changes) revert.task = previous.task
  if ('ignoreWorkingDays' in changes) revert.ignoreWorkingDays = previous.ignoreWorkingDays
  return revert
}

function pickPreviousTimeOffFields(
  previous: TimeOff,
  changes: Extract<PlanningIntent, { operation: 'timeOff.update' }>['changes']
): Extract<PlanningIntent, { operation: 'timeOff.update' }>['changes'] {
  const revert: Extract<PlanningIntent, { operation: 'timeOff.update' }>['changes'] = {}
  if ('resourceId' in changes) revert.resourceId = previous.resourceId
  if ('startDate' in changes) revert.startDate = previous.startDate
  if ('endDate' in changes) revert.endDate = previous.endDate
  if ('type' in changes) revert.type = previous.type
  if ('note' in changes) revert.note = previous.note
  return revert
}

function remapIntentId(intent: PlanningIntent, oldId: string, newId: string): PlanningIntent {
  switch (intent.operation) {
    case 'allocation.create':
      return intent.allocation.id === oldId
        ? { ...intent, allocation: { ...intent.allocation, id: newId } }
        : intent
    case 'allocation.update':
    case 'allocation.reassign':
    case 'allocation.delete':
      return intent.id === oldId ? { ...intent, id: newId } : intent
    case 'allocation.deleteGroup':
      return intent.ids.includes(oldId)
        ? { ...intent, ids: intent.ids.map((id) => (id === oldId ? newId : id)) }
        : intent
    case 'timeOff.create':
      return intent.timeOff.id === oldId
        ? { ...intent, timeOff: { ...intent.timeOff, id: newId } }
        : intent
    case 'timeOff.update':
    case 'timeOff.delete':
      return intent.id === oldId ? { ...intent, id: newId } : intent
    case 'timeOff.deleteGroup':
      return intent.ids.includes(oldId)
        ? { ...intent, ids: intent.ids.map((id) => (id === oldId ? newId : id)) }
        : intent
    case 'allocation.createGroup':
    case 'allocation.duplicate':
    case 'catalogue.archive':
    case 'catalogue.create':
    case 'catalogue.delete':
    case 'catalogue.restore':
    case 'catalogue.update':
    case 'closure.create':
    case 'closure.delete':
    case 'closure.update':
    case 'resource.archive':
    case 'resource.create':
    case 'resource.restore':
    case 'resource.update':
    case 'settings.update':
    case 'timeOff.repeat':
      return intent
  }
}

function remapEntryIds(
  entry: ScheduleHistoryEntry,
  remaps: ReadonlyArray<readonly [oldId: string, newId: string]>
): ScheduleHistoryEntry {
  const apply = (steps: readonly ScheduleHistoryStep[]): readonly ScheduleHistoryStep[] =>
    steps.map((step) => {
      let nextIntent = step.intent
      for (const [oldId, newId] of remaps) {
        nextIntent = remapIntentId(nextIntent, oldId, newId)
      }
      return nextIntent === step.intent ? step : { ...step, intent: nextIntent }
    })
  return {
    undo: apply(entry.undo),
    redo: apply(entry.redo),
  }
}

function stepTargetId(intent: PlanningIntent): string | null {
  switch (intent.operation) {
    case 'allocation.update':
    case 'allocation.reassign':
    case 'allocation.delete':
    case 'timeOff.update':
    case 'timeOff.delete':
      return intent.id
    case 'allocation.create':
    case 'allocation.createGroup':
    case 'allocation.deleteGroup':
    case 'allocation.duplicate':
    case 'catalogue.archive':
    case 'catalogue.create':
    case 'catalogue.delete':
    case 'catalogue.restore':
    case 'catalogue.update':
    case 'closure.create':
    case 'closure.delete':
    case 'closure.update':
    case 'resource.archive':
    case 'resource.create':
    case 'resource.restore':
    case 'resource.update':
    case 'settings.update':
    case 'timeOff.create':
    case 'timeOff.deleteGroup':
    case 'timeOff.repeat':
      return null
  }
}

/**
 * Refreshes `expectedUpdatedAt` on the opposite side of a history entry after an undo/redo step
 * commits so the next reverse step carries the latest server row timestamp.
 */
export function refreshHistoryEntryAfterStep(
  entry: ScheduleHistoryEntry,
  direction: 'undo' | 'redo',
  receipts: readonly PlanningMutationSuccess[]
): ScheduleHistoryEntry {
  const updatedAtById = new Map<string, string>()
  for (const receipt of receipts) {
    for (const upsert of receipt.changes.upserts) {
      if (upsert.entity === 'allocations' || upsert.entity === 'timeOff') {
        updatedAtById.set(upsert.row.id, upsert.row.updatedAt)
      }
    }
  }
  if (updatedAtById.size === 0) return entry
  const refreshSteps = (steps: readonly ScheduleHistoryStep[]): readonly ScheduleHistoryStep[] =>
    steps.map((step) => {
      const targetId = stepTargetId(step.intent)
      if (!targetId) return step
      const updatedAt = updatedAtById.get(targetId)
      return updatedAt ? { ...step, expectedUpdatedAt: updatedAt } : step
    })
  return direction === 'undo'
    ? { undo: entry.undo, redo: refreshSteps(entry.redo) }
    : { undo: refreshSteps(entry.undo), redo: entry.redo }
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
): BuiltScheduleHistoryEntry | null {
  switch (intent.operation) {
    case 'allocation.create': {
      const created =
        afterData.allocations.find((row) => row.id === intent.allocation.id) ??
        listUpsertedAllocations(receipt)[0]
      if (!created) return null
      return {
        entry: {
          undo: [stepOf({ operation: 'allocation.delete', id: created.id }, created.updatedAt)],
          redo: [stepOf(toAllocationCreate(created))],
        },
      }
    }
    case 'allocation.duplicate': {
      const created =
        afterData.allocations.find((row) => row.id === intent.occurrence.id) ??
        listUpsertedAllocations(receipt)[0]
      if (!created) return null
      return {
        entry: {
          undo: [stepOf({ operation: 'allocation.delete', id: created.id }, created.updatedAt)],
          redo: [stepOf(toAllocationCreate(created))],
        },
      }
    }
    case 'allocation.createGroup': {
      const created = listUpsertedAllocations(receipt)
      if (created.length === 0) return null
      return {
        entry: {
          undo: [
            stepOf({ operation: 'allocation.deleteGroup', ids: created.map((row) => row.id) }),
          ],
          redo: [stepOf(intent)],
        },
      }
    }
    case 'allocation.update': {
      const previous = beforeData.allocations.find((row) => row.id === intent.id)
      const updated =
        afterData.allocations.find((row) => row.id === intent.id) ??
        listUpsertedAllocations(receipt).find((row) => row.id === intent.id)
      if (!previous) return null
      const revertChanges = pickPreviousAllocationFields(previous, intent.changes)
      if (Object.keys(revertChanges).length === 0) return null
      return {
        entry: {
          undo: [
            stepOf(
              {
                operation: 'allocation.update',
                id: intent.id,
                changes: revertChanges,
              },
              updated?.updatedAt
            ),
          ],
          redo: [stepOf(intent)],
        },
      }
    }
    case 'allocation.reassign': {
      const previous = beforeData.allocations.find((row) => row.id === intent.id)
      const updated = afterData.allocations.find((row) => row.id === intent.id)
      if (!previous || !updated) return null
      return {
        entry: {
          undo: [
            stepOf(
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
              updated.updatedAt
            ),
          ],
          redo: [
            stepOf({
              operation: 'allocation.update',
              id: intent.id,
              changes: {
                resourceId: updated.resourceId,
                startDate: updated.startDate,
                endDate: updated.endDate,
                hoursPerDay: updated.hoursPerDay,
              },
            }),
          ],
        },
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
      const idRemaps = restored
        .filter(({ row, id }) => row.id !== id)
        .map(({ row, id }) => [row.id, id] as const)
      return {
        entry: {
          undo: restored.map(({ row, id }) => stepOf(toAllocationCreate(row, id))),
          redo:
            restored.length === 1
              ? [stepOf({ operation: 'allocation.delete', id: onlyRestored.id })]
              : [
                  stepOf({
                    operation: 'allocation.deleteGroup',
                    ids: restored.map(({ id }) => id),
                  }),
                ],
        },
        ...(idRemaps.length > 0 ? { idRemaps } : {}),
      }
    }
    case 'allocation.deleteGroup': {
      const removed = intent.ids
        .map((id) => beforeData.allocations.find((row) => row.id === id))
        .filter((row): row is Allocation => row !== undefined)
      if (removed.length === 0) return null
      const restored = removed.map((row) => ({ row, id: resolveRestoreId(row.id) }))
      const idRemaps = restored
        .filter(({ row, id }) => row.id !== id)
        .map(({ row, id }) => [row.id, id] as const)
      return {
        entry: {
          undo: restored.map(({ row, id }) => stepOf(toAllocationCreate(row, id))),
          redo: [
            stepOf({ operation: 'allocation.deleteGroup', ids: restored.map(({ id }) => id) }),
          ],
        },
        ...(idRemaps.length > 0 ? { idRemaps } : {}),
      }
    }
    case 'timeOff.create': {
      const created =
        afterData.timeOff.find((row) => row.id === intent.timeOff.id) ??
        listUpsertedTimeOff(receipt)[0]
      if (!created) return null
      return {
        entry: {
          undo: [stepOf({ operation: 'timeOff.delete', id: created.id }, created.updatedAt)],
          redo: [stepOf(toTimeOffCreate(created))],
        },
      }
    }
    case 'timeOff.repeat': {
      const created = listUpsertedTimeOff(receipt)
      if (created.length === 0) return null
      return {
        entry: {
          undo: [stepOf({ operation: 'timeOff.deleteGroup', ids: created.map((row) => row.id) })],
          redo: [stepOf(intent)],
        },
      }
    }
    case 'timeOff.update': {
      const previous = beforeData.timeOff.find((row) => row.id === intent.id)
      const updated =
        afterData.timeOff.find((row) => row.id === intent.id) ??
        listUpsertedTimeOff(receipt).find((row) => row.id === intent.id)
      if (!previous) return null
      const revertChanges = pickPreviousTimeOffFields(previous, intent.changes)
      if (Object.keys(revertChanges).length === 0) return null
      return {
        entry: {
          undo: [
            stepOf(
              {
                operation: 'timeOff.update',
                id: intent.id,
                changes: revertChanges,
              },
              updated?.updatedAt
            ),
          ],
          redo: [stepOf(intent)],
        },
      }
    }
    case 'timeOff.delete': {
      const removed = beforeData.timeOff.find((row) => row.id === intent.id)
      if (!removed) return null
      const restoredId = resolveRestoreId(removed.id)
      return {
        entry: {
          undo: [stepOf(toTimeOffCreate(removed, restoredId))],
          redo: [stepOf({ operation: 'timeOff.delete', id: restoredId })],
        },
        ...(removed.id !== restoredId ? { idRemaps: [[removed.id, restoredId] as const] } : {}),
      }
    }
    case 'timeOff.deleteGroup': {
      const removed = intent.ids
        .map((id) => beforeData.timeOff.find((row) => row.id === id))
        .filter((row): row is TimeOff => row !== undefined)
      if (removed.length === 0) return null
      const restored = removed.map((row) => ({ row, id: resolveRestoreId(row.id) }))
      const idRemaps = restored
        .filter(({ row, id }) => row.id !== id)
        .map(({ row, id }) => [row.id, id] as const)
      return {
        entry: {
          undo: restored.map(({ row, id }) => stepOf(toTimeOffCreate(row, id))),
          redo: [stepOf({ operation: 'timeOff.deleteGroup', ids: restored.map(({ id }) => id) })],
        },
        ...(idRemaps.length > 0 ? { idRemaps } : {}),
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
    record(
      entry: ScheduleHistoryEntry,
      idRemaps?: ReadonlyArray<readonly [oldId: string, newId: string]>
    ): ScheduleHistoryState {
      if (idRemaps && idRemaps.length > 0) {
        past = past.map((existing) => remapEntryIds(existing, idRemaps))
      }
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
