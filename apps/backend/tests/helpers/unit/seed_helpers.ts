import type { AppData } from '@capacitylens/shared/types/entities'

export const STUDIO = 'a-studio'
export const SEED_WEEK = '2026-06-01'

/** The demo studio's rows of every table. */
export function studio(data: AppData): AppData {
  const own = <T extends { companyId?: string; id: string }>(rows: T[]) =>
    rows.filter((row) => (row.companyId ?? row.id) === STUDIO)
  return {
    companies: own(data.companies),
    disciplines: own(data.disciplines),
    resources: own(data.resources),
    clients: own(data.clients),
    projects: own(data.projects),
    phases: own(data.phases),
    activities: own(data.activities),
    allocations: own(data.allocations),
    timeOff: own(data.timeOff),
    closures: own(data.closures),
  }
}

/** The one row matching a predicate; fails the test when there is none. */
export function only<T>(rows: T[], predicate: (row: T) => boolean): T {
  const row = rows.find(predicate)
  if (row === undefined) throw new Error('Expected a matching demo row.')
  return row
}
