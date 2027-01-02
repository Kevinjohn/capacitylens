import type { AppData } from '@capacitylens/shared/types/entities'
import {
  addDaysISO,
  calculateDayIndex,
  startOfWeekISO,
  formatISODate,
} from '@capacitylens/shared/lib/dateMath'
import { isValidISODate } from '@capacitylens/shared/lib/isoDates'
import { SEED_WEEK } from '#database/seed_data/constants'
import { nextMondayAfterWeekend } from '#database/seed_data/demo_days'
import { createOrgTables } from '#database/seed_data/org_tables'
import { createResources } from '#database/seed_data/resources'
import { createActivities } from '#database/seed_data/activities'
import { createAllocations } from '#database/seed_data/allocations'
import { createSchedule } from '#database/seed_data/schedule'
import { buildAnnualClosures } from '#database/seed_data/annual_closures'
import { leaveClosureGaps } from '#database/seed_data/closure_gaps'
import { withDemoStudio } from '#database/seed_data/demo_studio'

// Fictional seed data spans two companies to exercise server isolation. The disposable demo
// selects only a-studio, grown into a 37-person studio in seven disciplines (demo_studio.ts)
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

/** The disposable demo: on a weekend, put the next working week at the start of the seed window. */
export function seedForDemo(referenceDate = formatISODate(new Date())): AppData {
  return seedForCurrentWeek(nextMondayAfterWeekend(referenceDate) ?? referenceDate)
}
