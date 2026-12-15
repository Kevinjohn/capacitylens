import type {
  AppData,
  AppDataKey,
  Client,
  Project,
  ScopedEntityKey,
} from '@capacitylens/shared/types/entities'
import type { Role } from '@capacitylens/shared/account/types'
import { canSeePrivateNames, canSeeTimeOffNote } from '@capacitylens/shared/domain/access'
import { resolveDisplayName, projectForReader } from '#services/planning/restricted_fields'

/** Projects one row's restricted fields and display name for `role`. */
export function projectRowForReader<K extends AppDataKey>(
  table: K,
  row: AppData[K][number],
  role: Role
): AppData[K][number] {
  if (table === 'companies') return row
  const visibilityFlags = {
    canSeePrivateNames: canSeePrivateNames(role),
    canSeeTimeOffNote: canSeeTimeOffNote(role),
  }
  const projected = projectForReader(
    table,
    visibilityFlags,
    row as AppData[ScopedEntityKey][number]
  )
  if (table === 'clients' || table === 'projects') {
    return {
      ...projected,
      displayName: resolveDisplayName(projected as Client | Project),
    } as AppData[K][number]
  }
  return projected as AppData[K][number]
}

/**
 * The company state a reader with `role` receives: rows of `companyId` only, when one is named,
 * with each row's restricted fields projected for the role.
 */
export function projectStateForReader(
  data: AppData,
  companyId: string | undefined,
  role: Role
): AppData {
  const visibilityFlags = {
    canSeePrivateNames: canSeePrivateNames(role),
    canSeeTimeOffNote: canSeeTimeOffNote(role),
  }
  const scoped = <K extends ScopedEntityKey>(table: K) =>
    (companyId ? data[table].filter((row) => row.companyId === companyId) : data[table]).map(
      (row) => projectForReader(table, visibilityFlags, row)
    ) as AppData[K]
  // Each client and project carries the label its reader orders by, decided here once.
  const named = <K extends 'clients' | 'projects'>(table: K) =>
    scoped(table).map((row) => ({ ...row, displayName: resolveDisplayName(row) })) as AppData[K]
  return {
    companies: companyId ? data.companies.filter((row) => row.id === companyId) : data.companies,
    clients: named('clients'),
    disciplines: scoped('disciplines'),
    projects: named('projects'),
    phases: scoped('phases'),
    resources: scoped('resources'),
    activities: scoped('activities'),
    allocations: scoped('allocations'),
    timeOff: scoped('timeOff'),
    closures: scoped('closures'),
  }
}
