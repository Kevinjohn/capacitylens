import { isDeepStrictEqual } from 'node:util'
import { buildActiveData } from '@capacitylens/shared/domain/lifecycle'
import { APP_DATA_KEYS, type AppData, type AppDataKey } from '@capacitylens/shared/types/entities'
import type { PlanningMutationInput, ProjectedPlanningRow } from '#validators/planning/contracts'
import { asRecord, type WrittenRow } from '#services/planning/writer'

/** Whether every written row is the same before and after, ignoring its revision timestamp. */
export function changesNothing(written: WrittenRow[]): boolean {
  return written.every(({ before, after }) => {
    if (!before || !after) return false
    const stored = asRecord(before)
    const saved = asRecord(after)
    const fields = new Set([...Object.keys(stored), ...Object.keys(saved)])
    fields.delete('updatedAt')
    return [...fields].every((field) => isDeepStrictEqual(stored[field], saved[field]))
  })
}

/** Rows a mutation inserted, changed or removed between two projections. */
export function buildProjectionChanges(before: AppData, after: AppData) {
  const upserts: ProjectedPlanningRow[] = []
  const removed: Array<{ entity: AppDataKey; id: string }> = []
  for (const entity of APP_DATA_KEYS) {
    const previous = new Map(before[entity].map((row) => [row.id, row]))
    const currentIds = new Set(after[entity].map((row) => row.id))
    for (const row of after[entity]) {
      if (JSON.stringify(previous.get(row.id)) !== JSON.stringify(row)) {
        upserts.push({ entity, row } as ProjectedPlanningRow)
      }
    }
    for (const row of before[entity]) {
      if (!currentIds.has(row.id)) removed.push({ entity, id: row.id })
    }
  }
  return { upserts, removed }
}

/**
 * The tables an operation wrote, for the audit entry. A row hidden from the active projection both
 * before and after the write is left out, so a write to already-hidden rows names no table.
 */
export function listAuditedEntities(written: WrittenRow[], before: AppData, after: AppData) {
  const visibleBefore = indexVisibleIds(buildActiveData(before))
  const visibleAfter = indexVisibleIds(buildActiveData(after))
  return [
    ...new Set(
      written
        .filter(({ entity, id }) => visibleBefore(entity, id) || visibleAfter(entity, id))
        .map(({ entity }) => entity)
    ),
  ]
}

/** Whether a table of `state` holds a row id; each table is indexed once, on its first lookup. */
function indexVisibleIds(state: AppData) {
  const tables = new Map<AppDataKey, Set<string>>()
  return (entity: AppDataKey, id: string) => {
    let ids = tables.get(entity)
    if (!ids) {
      ids = new Set(state[entity].map((row: { id: string }) => row.id))
      tables.set(entity, ids)
    }
    return ids.has(id)
  }
}

/**
 * Fields whose change alters what a saved before-image may reveal: private names, and the activity
 * kind that decides which fields an activity carries.
 */
export const PRIVACY_TRIGGER_FIELDS: Partial<Record<AppDataKey, readonly string[]>> = {
  clients: ['isPrivate', 'codeName'],
  projects: ['isPrivate', 'codeName'],
  activities: ['kind'],
}

function triggerFields(entity: AppDataKey) {
  return PRIVACY_TRIGGER_FIELDS[entity] ?? []
}

/** A catalogue update that actually changes a privacy trigger field ends pending restoration. */
export function isRestorationInvalidated(
  intent: PlanningMutationInput['intent'],
  written: WrittenRow[]
) {
  if (intent.operation !== 'catalogue.update') return false
  const { entity, id, changes } = intent.entity
  const fields = triggerFields(entity)
  if (fields.length === 0) return false
  const row = written.find((item) => item.entity === entity && item.id === id)
  const stored = row?.before ? asRecord(row.before) : undefined
  const saved = row?.after ? asRecord(row.after) : undefined
  return fields.some((field) => Object.hasOwn(changes, field) && stored?.[field] !== saved?.[field])
}
