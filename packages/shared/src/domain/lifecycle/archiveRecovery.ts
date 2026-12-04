import type { Role } from '../../account/types.js'
import type { AppData, AppDataKey } from '../../types/entities.js'
import { can, canSeePrivateNames } from '../access.js'
import { redactPrivateName } from '../privateNames.js'
import { inspectLifecycleAncestry } from './ancestry.js'
import type { LifecycleAncestryRow } from './ancestry.js'
import { LIFECYCLE_ENTITY_KEYS, resolveLifecycleStatus } from './types.js'

/** The identity of the first archived ancestor preventing visibility. */
export type ArchivedParent = { entity: 'clients' | 'projects'; id: string; label: string }
// The archived flag and parent together discriminate the three recovery states on the wire.
type ArchiveRecoveryState =
  | { archived: true; parent: null } // Archived directly
  | { archived: false; parent: ArchivedParent } // Hidden by a parent
  | { archived: true; parent: ArchivedParent } // Archived under a parent

/**
 * Role-projected archive discovery row. Editors receive identity fields only; roles with
 * `members:manage` (Owner and Admin) also receive `detail` (job title) on resource rows.
 */
export type ArchiveRecoveryRow = { id: string; label: string } & ArchiveRecoveryState &
  (
    | {
        entity: 'resources'
        group: 'studio' | 'supplementary' | 'external' | 'placeholders'
        /** Resource job title; included only for roles with `members:manage`. */
        detail?: string
      }
    | { entity: 'clients' | 'projects' | 'activities' }
  )
/** A company-scoped list of recoverable identities. */
export type ArchiveRecovery = { companyId: string; rows: ArchiveRecoveryRow[] }

/**
 * Project recoverable rows for `role`: Editors receive identities without inactive details, while
 * roles with `members:manage` also receive each resource's job title as `detail`.
 */
export function archiveRecovery(data: AppData, companyId: string, role: Role): ArchiveRecovery {
  const includeResourceDetail = can(role, 'members:manage')
  const indexes = new Map<AppDataKey, Map<string, LifecycleAncestryRow>>()
  for (const table of ['resources', 'clients', 'projects', 'activities', 'phases'] as const) {
    indexes.set(
      table,
      new Map(
        data[table]
          .filter((row) => row.companyId === companyId)
          .map((row) => [row.id, row as unknown as LifecycleAncestryRow])
      )
    )
  }
  const lookup = (table: AppDataKey, id: string) => indexes.get(table)?.get(id)
  const label = (table: AppDataKey, row: LifecycleAncestryRow): string => {
    if ((table === 'clients' || table === 'projects') && !canSeePrivateNames(role)) {
      return redactPrivateName(row as unknown as AppData['clients'][number]).name
    }
    return typeof row.name === 'string' && row.name
      ? row.name
      : typeof row.jobTitle === 'string'
        ? row.jobTitle
        : ''
  }
  const rows: ArchiveRecoveryRow[] = []
  for (const entity of LIFECYCLE_ENTITY_KEYS) {
    for (const row of indexes.get(entity)?.values() ?? []) {
      const state = resolveLifecycleStatus(row)
      if (entity === 'clients' && row.builtin === true) continue
      const ancestry = inspectLifecycleAncestry(entity, row, lookup)
      let parent: ArchivedParent | null = null
      if (ancestry.kind === 'hidden') {
        const ancestor = ancestry.inactiveAncestor
        if (ancestor.table === 'clients' || ancestor.table === 'projects') {
          const source = lookup(ancestor.table, ancestor.id)
          if (source) {
            parent = {
              entity: ancestor.table,
              id: ancestor.id,
              label: label(ancestor.table, source),
            }
          }
        }
      }
      const archived = state === 'archived'
      const recovery: ArchiveRecoveryState | null = archived
        ? parent === null
          ? { archived, parent: null }
          : { archived, parent }
        : parent === null
          ? null
          : { archived, parent }
      if (!recovery) continue
      const identity = { id: row.id, label: label(entity, row), ...recovery }
      if (entity === 'resources') {
        const group =
          row.kind === 'placeholder'
            ? 'placeholders'
            : row.kind === 'external'
              ? 'external'
              : row.engagement === 'supplementary'
                ? 'supplementary'
                : 'studio'
        rows.push({
          ...identity,
          entity,
          group,
          ...(includeResourceDetail
            ? { detail: typeof row.jobTitle === 'string' ? row.jobTitle : '' }
            : {}),
        })
      } else rows.push({ ...identity, entity })
    }
  }
  rows.sort(
    (a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id)
  )
  return { companyId, rows }
}
