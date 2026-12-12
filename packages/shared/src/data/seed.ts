import type { AppData } from '../types/entities.js'
import { addDaysISO, calculateDayIndex, startOfWeekISO, formatISODate } from '../lib/dateMath.js'
import { isValidISODate } from '../lib/isoDates.js'
import { SEED_WEEK } from './seed/constants.js'
import { createOrgTables } from './seed/orgTables.js'
import { createResources } from './seed/resources.js'
import { createActivities } from './seed/activities.js'
import { createAllocations } from './seed/allocations.js'
import { createSchedule } from './seed/schedule.js'
import { buildAnnualClosures } from './seed/annualClosures.js'
import { leaveClosureGaps } from './seed/closureGaps.js'
import { withDemoStudio } from './seed/demoStudio.js'

// Fictional seed data spans two companies to exercise server isolation. The disposable demo
// selects only a-studio, grown into a 37-person studio in seven disciplines (seed/demoStudio.ts)
// so its people lists run past one page. Its schedule includes overlapping allocations, limited-day
// and part-time people, project-bound placeholders, partner studios, time off and annual closures.

/** Build deterministic fictional company, people and scheduling seed data. */
export function seed(): AppData {
  const { companies, disciplines, clients, projects, phases } = createOrgTables()
  return {
    companies,
    disciplines,
    resources: createResources(),
    clients,
    projects,
    phases,
    activities: createActivities(),
    allocations: createAllocations(),
    ...createSchedule(),
  }
}

/** The demo studio: the fixture seed plus its 37-person studio, on the fixed seed week. */
export function demoSeed(): AppData {
  return withDemoStudio(seed(), SEED_WEEK)
}

/** The demo studio shifted onto the week containing `referenceDate`.
 * Keep `seed()` fixed for reproducible tests; disposable server demo entry points use this variant
 * so a new visitor never lands on an empty, expired schedule. Allocations, time off and
 * availability dates keep their place relative to the week; annual closures keep their real
 * calendar dates and leave gaps in the allocation schedule.
 *
 * @throws RangeError when the shifted schedule leaves the four-digit date range. */
export function seedForCurrentWeek(referenceDate = formatISODate(new Date())): AppData {
  const week = startOfWeekISO(referenceDate)
  const shift = (date: string) => {
    const shifted = addDaysISO(week, calculateDayIndex(date, SEED_WEEK))
    if (!isValidISODate(shifted)) {
      throw new RangeError('The demo week cannot extend beyond the supported date range.')
    }
    return shifted
  }
  const shiftOptional = (date: string | null) => (date === null ? null : shift(date))
  const data = demoSeed()
  const shifted = {
    ...data,
    resources: data.resources.map((row) => ({
      ...row,
      firstAvailableDate: shiftOptional(row.firstAvailableDate),
      lastAvailableDate: shiftOptional(row.lastAvailableDate),
    })),
    allocations: data.allocations.map((row) => ({
      ...row,
      startDate: shift(row.startDate),
      endDate: shift(row.endDate),
    })),
    timeOff: data.timeOff.map((row) => ({
      ...row,
      startDate: shift(row.startDate),
      endDate: shift(row.endDate),
    })),
    closures: buildAnnualClosures(week),
  }
  return { ...shifted, allocations: leaveClosureGaps(shifted) }
}
