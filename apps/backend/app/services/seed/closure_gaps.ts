import { addDaysISO, getWeekday } from '@capacitylens/shared/lib/dateMath'
import {
  isStartOnNonEffectiveWeekday,
  normalizeCompanyWorkingDays,
  resolveEffectiveWorkingWeek,
} from '@capacitylens/shared/lib/workingWeek'
import type { AppData, ISODate } from '@capacitylens/shared/types/entities'

/** Leave annual closures free of work in the disposable demo's initial schedule. */
export function leaveClosureGaps(data: AppData): AppData['allocations'] {
  const closures = [...data.closures].sort((a, b) => a.startDate.localeCompare(b.startDate))
  const resourcesById = new Map(data.resources.map((row) => [row.id, row]))
  const companiesById = new Map(data.companies.map((row) => [row.id, row]))

  return data.allocations.flatMap((row) => {
    const overlapping = closures.filter(
      (closure) =>
        closure.companyId === row.companyId &&
        closure.startDate <= row.endDate &&
        closure.endDate >= row.startDate
    )
    if (overlapping.length === 0) return [row]

    const resource = resourcesById.get(row.resourceId)
    const company = companiesById.get(row.companyId)
    if (!resource || !company) throw new Error(`Invalid demo allocation references: ${row.id}`)
    const workingDays = normalizeCompanyWorkingDays(company.workingDays, company.weekStartsOn ?? 1)
    const week = resolveEffectiveWorkingWeek(resource, workingDays)
    const segments: AppData['allocations'] = []
    let startDate = row.startDate
    const append = (endDate: ISODate) => {
      let segmentStart = startDate
      while (
        segmentStart <= endDate &&
        isStartOnNonEffectiveWeekday(week, row.ignoreWorkingDays ?? false, getWeekday(segmentStart))
      ) {
        segmentStart = addDaysISO(segmentStart, 1)
      }
      if (segmentStart <= endDate) {
        const id = segments.length === 0 ? row.id : `${row.id}-after-${segmentStart}`
        segments.push({ ...row, id, startDate: segmentStart, endDate })
      }
    }

    for (const closure of overlapping) {
      if (startDate < closure.startDate) append(addDaysISO(closure.startDate, -1))
      if (closure.endDate >= row.endDate) return segments
      if (closure.endDate >= startDate) startDate = addDaysISO(closure.endDate, 1)
    }
    append(row.endDate)
    return segments
  })
}
