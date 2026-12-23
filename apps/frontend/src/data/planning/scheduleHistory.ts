import type { PlanningIntent, PlanningMutationSuccess } from '@/api/planningContracts'
import { listUpdatedAts } from '@/data/planning/planningIntents'
import type { PlanningIntentRequest } from '@/data/planning/planningIntents'
import type { Allocation, AppData, TimeOff } from '@capacitylens/shared/types/entities'

type IntentOf<Operation extends PlanningIntent['operation']> = Extract<
  PlanningIntent,
  { operation: Operation }
>

/** What Undo and Redo send: put rows back, delete them, or edit one. */
type ScheduleStep = IntentOf<
  | 'allocation.restoreGroup'
  | 'allocation.deleteGroup'
  | 'allocation.update'
  | 'timeOff.restoreGroup'
  | 'timeOff.deleteGroup'
  | 'timeOff.update'
>

/** Maximum number of recent schedule actions kept in client-side undo history. */
export const MAX_SCHEDULE_HISTORY = 10

/** Availability of client-side schedule undo and redo for the active company. */
export interface ScheduleHistoryState {
  canUndo: boolean
  canRedo: boolean
}

/** One reversible schedule action: the one intent that takes it back, and the one that applies it
 * again. Each commits or is refused as a whole. */
export interface ScheduleHistoryEntry {
  readonly undo: ScheduleStep
  readonly redo: ScheduleStep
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

interface RestoredRow<Row> {
  row: Row
  id: string
}

function restoreAllocations(
  restored: ReadonlyArray<RestoredRow<Allocation>>
): IntentOf<'allocation.restoreGroup'> {
  return {
    operation: 'allocation.restoreGroup',
    allocations: restored.map(({ row, id }) => ({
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
    })),
  }
}

function restoreTimeOff(
  restored: ReadonlyArray<RestoredRow<TimeOff>>
): IntentOf<'timeOff.restoreGroup'> {
  return {
    operation: 'timeOff.restoreGroup',
    timeOff: restored.map(({ row, id }) => ({
      id,
      resourceId: row.resourceId,
      startDate: row.startDate,
      endDate: row.endDate,
      type: row.type,
      // Omit `note` when empty so Editor role restores are never refused by restricted-field rules.
      ...(row.note != null ? { note: row.note } : {}),
    })),
  }
}

const underOwnId = <Row extends { id: string }>(row: Row): RestoredRow<Row> => ({ row, id: row.id })

/** The entry for rows that were just created: Undo deletes them, Redo puts the same rows back. */
function buildCreatedEntry<Row extends { id: string }>(
  created: readonly Row[],
  { remove, restore }: RowIntents<Row>
): BuiltScheduleHistoryEntry | null {
  if (created.length === 0) return null
  return {
    entry: { undo: remove(created.map((row) => row.id)), redo: restore(created.map(underOwnId)) },
  }
}

/** The entry for rows that were just deleted: Undo puts them back, Redo deletes them again. */
function buildDeletedEntry<Row extends { id: string }>(
  rows: readonly Row[],
  ids: readonly string[],
  { remove, restore }: RowIntents<Row>
): BuiltScheduleHistoryEntry | null {
  const deleted = ids
    .map((id) => rows.find((row) => row.id === id))
    .filter((row): row is Row => row !== undefined)
  if (deleted.length === 0) return null
  const restored = deleted.map((row) => ({ row, id: resolveRestoreId(row.id) }))
  const idRemaps = restored
    .filter(({ row, id }) => row.id !== id)
    .map(({ row, id }) => [row.id, id] as const)
  return {
    entry: { undo: restore(restored), redo: remove(restored.map(({ id }) => id)) },
    ...(idRemaps.length > 0 ? { idRemaps } : {}),
  }
}

/** How one table's rows are deleted and put back. */
interface RowIntents<Row> {
  remove: (ids: string[]) => ScheduleStep
  restore: (restored: ReadonlyArray<RestoredRow<Row>>) => ScheduleStep
}

const ALLOCATION_INTENTS: RowIntents<Allocation> = {
  remove: (ids) => ({ operation: 'allocation.deleteGroup', ids }),
  restore: restoreAllocations,
}

const TIME_OFF_INTENTS: RowIntents<TimeOff> = {
  remove: (ids) => ({ operation: 'timeOff.deleteGroup', ids }),
  restore: restoreTimeOff,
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

function remapStepId(step: ScheduleStep, oldId: string, newId: string): ScheduleStep {
  const remap = (id: string) => (id === oldId ? newId : id)
  switch (step.operation) {
    case 'allocation.restoreGroup':
      return {
        ...step,
        allocations: step.allocations.map((row) => ({ ...row, id: remap(row.id) })),
      }
    case 'timeOff.restoreGroup':
      return { ...step, timeOff: step.timeOff.map((row) => ({ ...row, id: remap(row.id) })) }
    case 'allocation.deleteGroup':
    case 'timeOff.deleteGroup':
      return { ...step, ids: step.ids.map(remap) }
    case 'allocation.update':
    case 'timeOff.update':
      return { ...step, id: remap(step.id) }
  }
}

function remapEntryIds(
  entry: ScheduleHistoryEntry,
  remaps: ReadonlyArray<readonly [oldId: string, newId: string]>
): ScheduleHistoryEntry {
  const apply = (step: ScheduleStep): ScheduleStep =>
    remaps.reduce((remapped, [oldId, newId]) => remapStepId(remapped, oldId, newId), step)
  return {
    undo: apply(entry.undo),
    redo: apply(entry.redo),
  }
}

/**
 * A step with the `updatedAt` this page holds for each row it changes, read when the step is sent:
 * an earlier step gives the row a new timestamp, so a recorded one would be refused as stale. A
 * restore names none, because its rows do not exist yet.
 */
export function withHeldTimestamps(step: ScheduleStep, data: AppData): PlanningIntentRequest {
  const rows: ReadonlyArray<{ id: string; updatedAt: string }> = step.operation.startsWith(
    'timeOff.'
  )
    ? data.timeOff
    : data.allocations
  switch (step.operation) {
    case 'allocation.restoreGroup':
    case 'timeOff.restoreGroup':
      return { intent: step }
    case 'allocation.deleteGroup':
    case 'timeOff.deleteGroup': {
      const { ids } = step
      const held = rows.filter((row) => ids.includes(row.id))
      return { intent: { ...step, expectedUpdatedAts: listUpdatedAts(held) } }
    }
    case 'allocation.update':
    case 'timeOff.update': {
      const held = rows.find((row) => row.id === step.id)
      return { intent: step, ...(held ? { expectedUpdatedAt: held.updatedAt } : {}) }
    }
  }
}

const isScheduleTable = (entity: keyof AppData): entity is 'allocations' | 'timeOff' =>
  entity === 'allocations' || entity === 'timeOff'

/**
 * Whether the page still holds every schedule row as this write left it. A read that lands with the
 * receipt can already carry a colleague's later change, which an Undo of this write must not adopt.
 */
export function holdsWrittenRows(data: AppData, receipt: PlanningMutationSuccess): boolean {
  return receipt.changes.upserts.every(
    ({ entity, row }) =>
      !isScheduleTable(entity) ||
      data[entity].some((held) => held.id === row.id && held.updatedAt === row.updatedAt)
  )
}

/**
 * Whether a change outside the schedule altered or hid rows that recorded steps may name, such as
 * archiving a person or detaching bookings from a project.
 */
export function disturbsScheduleHistory({ changes }: PlanningMutationSuccess): boolean {
  return (
    changes.upserts.some(({ entity }) => isScheduleTable(entity)) ||
    changes.removed.some(
      ({ entity }) =>
        isScheduleTable(entity) ||
        entity === 'resources' ||
        entity === 'activities' ||
        entity === 'projects'
    )
  )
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
    case 'allocation.create':
    case 'allocation.duplicate':
    case 'allocation.createGroup':
      return buildCreatedEntry(listUpsertedAllocations(receipt), ALLOCATION_INTENTS)
    case 'allocation.update': {
      const previous = beforeData.allocations.find((row) => row.id === intent.id)
      if (!previous) return null
      const revertChanges = pickPreviousAllocationFields(previous, intent.changes)
      if (Object.keys(revertChanges).length === 0) return null
      return {
        entry: {
          undo: {
            operation: 'allocation.update',
            id: intent.id,
            changes: revertChanges,
          },
          redo: intent,
        },
      }
    }
    case 'allocation.reassign': {
      const previous = beforeData.allocations.find((row) => row.id === intent.id)
      const updated = afterData.allocations.find((row) => row.id === intent.id)
      if (!previous || !updated) return null
      return {
        entry: {
          undo: {
            operation: 'allocation.update',
            id: intent.id,
            changes: {
              resourceId: previous.resourceId,
              startDate: previous.startDate,
              endDate: previous.endDate,
              hoursPerDay: previous.hoursPerDay,
            },
          },
          redo: {
            operation: 'allocation.update',
            id: intent.id,
            changes: {
              resourceId: updated.resourceId,
              startDate: updated.startDate,
              endDate: updated.endDate,
              hoursPerDay: updated.hoursPerDay,
            },
          },
        },
      }
    }
    case 'allocation.delete':
      return buildDeletedEntry(
        beforeData.allocations,
        listRemovedIds(receipt, 'allocations'),
        ALLOCATION_INTENTS
      )
    case 'allocation.deleteGroup':
      return buildDeletedEntry(beforeData.allocations, intent.ids, ALLOCATION_INTENTS)
    case 'timeOff.create':
    case 'timeOff.repeat':
      return buildCreatedEntry(listUpsertedTimeOff(receipt), TIME_OFF_INTENTS)
    case 'timeOff.update': {
      const previous = beforeData.timeOff.find((row) => row.id === intent.id)
      if (!previous) return null
      const revertChanges = pickPreviousTimeOffFields(previous, intent.changes)
      if (Object.keys(revertChanges).length === 0) return null
      return {
        entry: {
          undo: {
            operation: 'timeOff.update',
            id: intent.id,
            changes: revertChanges,
          },
          redo: intent,
        },
      }
    }
    case 'timeOff.delete':
      return buildDeletedEntry(beforeData.timeOff, [intent.id], TIME_OFF_INTENTS)
    case 'timeOff.deleteGroup':
      return buildDeletedEntry(beforeData.timeOff, intent.ids, TIME_OFF_INTENTS)
    // Only Undo and Redo send a restore, and a step is not itself recorded.
    case 'allocation.restoreGroup':
    case 'timeOff.restoreGroup':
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
    /** Moves the entry just stepped to the other stack, unless history changed while it saved. */
    commitStep(direction: 'undo' | 'redo', entry: ScheduleHistoryEntry): ScheduleHistoryState {
      if (this.peek(direction) !== entry) return snapshot()
      if (direction === 'undo') {
        past = past.slice(0, -1)
        future = [...future.slice(-(maxEntries - 1)), entry]
      } else {
        future = future.slice(0, -1)
        past = [...past.slice(-(maxEntries - 1)), entry]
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
