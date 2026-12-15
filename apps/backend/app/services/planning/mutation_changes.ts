import { isDeepStrictEqual } from 'node:util'
import { buildActiveData } from '@capacitylens/shared/domain/lifecycle'
import type { Role } from '@capacitylens/shared/account/types'
import { APP_DATA_KEYS, type AppData, type AppDataKey } from '@capacitylens/shared/types/entities'
import type { ProjectedPlanningRow } from '#validators/planning/contracts'
import { projectRowForReader } from '#services/planning/state_projection'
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

/**
 * Projects only the rows written by a non-lifecycle mutation into receipt `upserts` and `removed`,
 * avoiding full-company state cloning and double projection.
 */
export function buildWrittenProjectionChanges(
  written: WrittenRow[],
  beforeActive: AppData,
  afterActive: AppData,
  role: Role
) {
  const upserts: ProjectedPlanningRow[] = []
  const removed: Array<{ entity: AppDataKey; id: string }> = []
  const seen = new Set<string>()
  const beforeMaps = new Map<AppDataKey, Map<string, AppData[AppDataKey][number]>>()
  const afterMaps = new Map<AppDataKey, Map<string, AppData[AppDataKey][number]>>()
  const getBefore = (entity: AppDataKey) => {
    let map = beforeMaps.get(entity)
    if (!map) {
      map = new Map(beforeActive[entity].map((row) => [row.id, row]))
      beforeMaps.set(entity, map)
    }
    return map
  }
  const getAfter = (entity: AppDataKey) => {
    let map = afterMaps.get(entity)
    if (!map) {
      map = new Map(afterActive[entity].map((row) => [row.id, row]))
      afterMaps.set(entity, map)
    }
    return map
  }
  for (const { entity, id } of written) {
    const key = `${entity}\u0000${id}`
    if (seen.has(key)) continue
    seen.add(key)
    const prev = getBefore(entity).get(id)
    const next = getAfter(entity).get(id)
    if (next) {
      const projectedNext = projectRowForReader(entity, next, role)
      if (!prev) {
        upserts.push({ entity, row: projectedNext } as ProjectedPlanningRow)
      } else {
        const projectedPrev = projectRowForReader(entity, prev, role)
        if (!isDeepStrictEqual(projectedPrev, projectedNext)) {
          upserts.push({ entity, row: projectedNext } as ProjectedPlanningRow)
        }
      }
    } else if (prev) {
      removed.push({ entity, id })
    }
  }
  return { upserts, removed }
}

/**
 * Diffs active visibility for lifecycle archive/restore operations where archiving or restoring a
 * parent hides or reveals descendant rows, projecting only rows whose active membership or content
 * changed.
 */
export function buildLifecycleProjectionChanges(
  beforeActive: AppData,
  afterActive: AppData,
  role: Role
) {
  const upserts: ProjectedPlanningRow[] = []
  const removed: Array<{ entity: AppDataKey; id: string }> = []
  for (const entity of APP_DATA_KEYS) {
    const previous = new Map(beforeActive[entity].map((row) => [row.id, row]))
    const currentIds = new Set(afterActive[entity].map((row) => row.id))
    for (const row of afterActive[entity]) {
      const prev = previous.get(row.id)
      if (!prev) {
        upserts.push({
          entity,
          row: projectRowForReader(entity, row, role),
        } as ProjectedPlanningRow)
      } else if (prev !== row) {
        const projectedPrev = projectRowForReader(entity, prev, role)
        const projectedNext = projectRowForReader(entity, row, role)
        if (!isDeepStrictEqual(projectedPrev, projectedNext)) {
          upserts.push({ entity, row: projectedNext } as ProjectedPlanningRow)
        }
      }
    }
    for (const row of beforeActive[entity]) {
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
