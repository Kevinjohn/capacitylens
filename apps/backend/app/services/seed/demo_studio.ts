import type { AppData, ISODate } from '@capacitylens/shared/types/entities'
import { STUDIO } from '#services/seed/constants'
import { buildAnnualClosures } from '#services/seed/annual_closures'
import {
  createDemoDisciplines,
  createDemoResources,
  matchDisciplineColor,
} from '#services/seed/demo_roster'
import { createDemoSchedule, matchDemoHours } from '#services/seed/demo_schedule'
import { createDemoWork, matchClientColors } from '#services/seed/demo_work'

/**
 * The fixture seed grown into the disposable demo's studio: seven disciplines, 37 active people,
 * placeholders, partner studios, four clients with seven active projects in one colour per client,
 * nine weeks of work in short stints, time off and the annual closures that follow `closureWeek`. Placeholders and partner studios are
 * shown from the start. Tests keep using the smaller fixture.
 */
export function withDemoStudio(data: AppData, closureWeek: ISODate): AppData {
  const work = createDemoWork()
  const schedule = createDemoSchedule()
  return {
    companies: data.companies.map((company) =>
      company.id === STUDIO
        ? { ...company, placeholdersEnabled: true, externalEnabled: true }
        : company
    ),
    disciplines: [
      ...createDemoDisciplines(),
      ...data.disciplines.filter((row) => row.companyId !== STUDIO),
    ],
    resources: [...data.resources.map(matchDisciplineColor), ...createDemoResources()],
    clients: [...data.clients.map(matchClientColors), ...work.clients],
    projects: [...data.projects.map(matchClientColors), ...work.projects],
    phases: [...data.phases, ...work.phases],
    activities: [...data.activities, ...work.activities],
    allocations: [...data.allocations.map(matchDemoHours), ...schedule.allocations],
    timeOff: [...data.timeOff, ...schedule.timeOff],
    closures: [...data.closures, ...buildAnnualClosures(closureWeek)],
  }
}
