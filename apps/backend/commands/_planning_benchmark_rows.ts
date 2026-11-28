import { randomUUID } from 'node:crypto'
import type {
  Activity,
  AllocationStatus,
  AppData,
  ISODate,
  Project,
  TimeOffType,
} from '@capacitylens/shared/types/entities'
import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import { buildInternalClient } from '@capacitylens/shared/data/internalClient'
import { buildDefaultCompanyWorkingDays } from '@capacitylens/shared/lib/companyWorkingDays'
import { PRESET_COLORS } from '@capacitylens/shared/lib/color'
import { addDaysISO, getWeekday, startOfWeekISO } from '@capacitylens/shared/lib/dateMath'

// The fictional agency the planning benchmark seeds. The `_` prefix keeps the Ace loader from
// reading this file as a command.

/** One benchmark size: the people, the span of planning they hold and the allocations in it. */
export interface BenchmarkScale {
  people: number
  months: number
  allocations: number
  clients: number
  projects: number
  disciplines: number
}

export const benchmarkScales = {
  small: { people: 15, months: 6, allocations: 1_500, clients: 4, projects: 8, disciplines: 4 },
  medium: {
    people: 35,
    months: 24,
    allocations: 12_000,
    clients: 10,
    projects: 30,
    disciplines: 6,
  },
  large: { people: 60, months: 48, allocations: 35_000, clients: 18, projects: 70, disciplines: 8 },
} satisfies Record<string, BenchmarkScale>

export type BenchmarkScaleName = keyof typeof benchmarkScales

/** The seeded company, with the days each person cannot start new work. */
export interface BenchmarkCompany {
  data: AppData
  companyId: string
  /** `<resourceId>|<date>` for each time-off day and `*|<date>` for each closure day. */
  unavailable: Set<string>
  /** The Monday of the current week; benchmark creates land near it. */
  thisWeek: ISODate
}

const people = [
  'Bruce Wayne',
  'Diana Prince',
  'Clark Kent',
  'Barry Allen',
  'Hal Jordan',
  'Arthur Curry',
  'Victor Stone',
  'Oliver Queen',
  'Dinah Lance',
  'Kara Danvers',
  'Barbara Gordon',
  'Dick Grayson',
  'Selina Kyle',
  'John Stewart',
  "J'onn J'onzz",
  'Zatanna Zatara',
  'Ted Kord',
  'Jaime Reyes',
  'Kate Kane',
  'Wally West',
  'Peter Parker',
  'Tony Stark',
  'Steve Rogers',
  'Natasha Romanoff',
  'Bruce Banner',
  'Thor Odinson',
  'Wanda Maximoff',
  'Carol Danvers',
  'Sam Wilson',
  'Clint Barton',
  'Jennifer Walters',
  'Matt Murdock',
  'Jessica Jones',
  'Luke Cage',
  'Danny Rand',
  'Stephen Strange',
  "T'Challa",
  'Shuri Udaku',
  'Scott Lang',
  'Hope van Dyne',
  'Kamala Khan',
  'Miles Morales',
  'Gwen Stacy',
  'Ororo Munroe',
  'Jean Grey',
  'Scott Summers',
  'Kitty Pryde',
  'Logan Howlett',
  'Hank McCoy',
  'Kurt Wagner',
  'Reed Richards',
  'Sue Storm',
  'Johnny Storm',
  'Ben Grimm',
  'Monica Rambeau',
  'Riri Williams',
  'Kate Bishop',
  'America Chavez',
  'Elektra Natchios',
  'Frank Castle',
] as const

const disciplines = [
  'Design',
  'Development',
  'Copywriting',
  'Strategy',
  'Project Management',
  'Motion',
  'Research',
  'Quality Assurance',
] as const

const clients = [
  'Queen Consolidated',
  'LexCorp',
  'Daily Planet',
  'Oscorp',
  'Pym Technologies',
  'Roxxon Energy',
  'Kord Industries',
  'Ferris Aircraft',
  'S.T.A.R. Labs',
  'Rand Corporation',
  'Alchemax',
  'Damage Control',
  'Gotham Gazette',
  'Daily Bugle',
  'Palmer Technologies',
  'Stagg Industries',
  'Nelson & Murdock',
  'Big Belly Burger',
] as const

const projectKinds = [
  'Website relaunch',
  'Brand refresh',
  'Product launch',
  'Annual report',
  'Campaign',
  'Design system',
  'App redesign',
  'Intranet',
] as const

const phases = ['Discovery', 'Build', 'Launch'] as const
const projectActivities = [
  ['Research', 'Discovery'],
  ['Wireframes', 'Discovery'],
  ['Visual design', 'Build'],
  ['Front-end build', 'Build'],
  ['Content', 'Build'],
  ['Launch support', 'Launch'],
] as const
const internalActivities = ['Admin', 'Internal meeting', 'Training'] as const
const allProjectsActivities = ['Workshop', 'Client review'] as const
const closures = [
  ['New Year', '01-01', 1],
  ['Spring holiday', '04-03', 2],
  ['May holiday', '05-04', 1],
  ['Summer holiday', '08-31', 1],
  ['Winter closure', '12-24', 8],
] as const
const hours = [2, 4, 4, 6, 8, 8] as const

/** A deterministic generator, so every run of one scale seeds the same shape of plan. */
function createRandom(seed: number) {
  let state = seed >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
  return {
    next,
    integer: (below: number) => Math.floor(next() * below),
    pick: <T>(values: readonly T[]): T => cycle(values, Math.floor(next() * values.length)),
  }
}

/** The value at `index`, counting round the list again past its end. */
export function cycle<T>(values: readonly T[], index: number): T {
  const value = values[index % values.length]
  if (value === undefined) throw new Error('There is nothing to choose from.')
  return value
}

/** Builds one company's planning at `scale`, ending three months after the week of `today`. */
export function buildBenchmarkCompany(name: BenchmarkScaleName, today: ISODate): BenchmarkCompany {
  const scale = benchmarkScales[name]
  const random = createRandom(scale.allocations)
  const now = new Date().toISOString()
  const companyId = randomUUID()
  const thisWeek = startOfWeekISO(today)
  const weeks = Math.round((scale.months * 52) / 12)
  const lastWeek = addDaysISO(thisWeek, 13 * 7)
  const firstWeek = addDaysISO(lastWeek, -(weeks - 1) * 7)
  const lastDay = addDaysISO(lastWeek, 4)
  const scoped = { companyId, createdAt: now, updatedAt: now }
  const color = (index: number) => cycle(PRESET_COLORS, index * 7)

  const data: AppData = {
    companies: [
      {
        ...NULLABLE_FIELDS.companies,
        id: companyId,
        createdAt: now,
        updatedAt: now,
        name: 'Daily Planet Studio',
        color: '#2d75da',
        timezone: 'Europe/London',
        workingDays: buildDefaultCompanyWorkingDays(),
      },
    ],
    disciplines: disciplines.slice(0, scale.disciplines).map((discipline, index) => ({
      ...scoped,
      id: randomUUID(),
      name: discipline,
      color: color(index),
      sortOrder: index,
    })),
    clients: [
      buildInternalClient(companyId, now),
      ...clients.slice(0, scale.clients).map((client, index) => ({
        ...NULLABLE_FIELDS.clients,
        ...scoped,
        id: randomUUID(),
        name: client,
        color: color(index + 3),
      })),
    ],
    resources: [],
    projects: [],
    phases: [],
    activities: [],
    allocations: [],
    timeOff: [],
    closures: [],
  }

  data.resources = people.slice(0, scale.people).map((person, index) => {
    const discipline = cycle(data.disciplines, index)
    const freelancer = index % 9 === 8
    return {
      ...NULLABLE_FIELDS.resources,
      ...scoped,
      id: randomUUID(),
      kind: 'person',
      name: person,
      jobTitle: discipline.name,
      disciplineId: discipline.id,
      employmentType: freelancer ? 'freelancer' : 'permanent',
      engagement: freelancer ? 'supplementary' : 'studio',
      workingHoursPerDay: 8,
      workingDays: [1, 2, 3, 4, 5],
      halfDays: [],
      color: discipline.color ?? color(index),
    }
  })

  // Projects run eight to twenty-six weeks, spread evenly across the planned span.
  const windows: Array<{ project: Project; start: ISODate; end: ISODate }> = []
  const external = data.clients.slice(1)
  for (let index = 0; index < scale.projects; index++) {
    const client = cycle(external, index)
    const length = Math.min(weeks, 8 + random.integer(19))
    const offset = Math.floor((index * Math.max(1, weeks - length)) / scale.projects)
    const start = addDaysISO(firstWeek, offset * 7)
    const project: Project = {
      ...NULLABLE_FIELDS.projects,
      ...scoped,
      id: randomUUID(),
      name: `${client.name} ${cycle(projectKinds, index)}`,
      clientId: client.id,
      color: color(index + 11),
    }
    data.projects.push(project)
    windows.push({ project, start, end: addDaysISO(start, length * 7 - 3) })
    const projectPhases = phases.map((phase) => ({
      ...scoped,
      id: randomUUID(),
      name: phase,
      projectId: project.id,
    }))
    data.phases.push(...projectPhases)
    for (const [activity, phase] of projectActivities) {
      data.activities.push({
        ...NULLABLE_FIELDS.activities,
        ...scoped,
        id: randomUUID(),
        name: activity,
        kind: 'project',
        projectId: project.id,
        phaseId: projectPhases.find((row) => row.name === phase)?.id ?? null,
      })
    }
  }
  const studioActivities: Activity[] = [
    ...internalActivities.map((activity) => ({ activity, kind: 'internal' as const })),
    ...allProjectsActivities.map((activity) => ({ activity, kind: 'allProjects' as const })),
  ].map(({ activity, kind }) => ({
    ...NULLABLE_FIELDS.activities,
    ...scoped,
    id: randomUUID(),
    name: activity,
    kind,
  }))
  data.activities.push(...studioActivities)

  const unavailable = new Set<string>()
  const firstYear = Number(firstWeek.slice(0, 4))
  for (let year = firstYear; year <= Number(lastDay.slice(0, 4)); year++) {
    for (const [closure, day, length] of closures) {
      const startDate = `${year}-${day}`
      const endDate = addDaysISO(startDate, length - 1)
      if (endDate < firstWeek || startDate > lastDay) continue
      data.closures.push({ ...scoped, id: randomUUID(), name: closure, startDate, endDate })
      for (let offset = 0; offset < length; offset++) {
        unavailable.add(`*|${addDaysISO(startDate, offset)}`)
      }
    }
  }

  // About nine absences a year each: holidays of one to five days and single sick days.
  const absences = Math.max(2, Math.round((scale.months * 9) / 12))
  for (const resource of data.resources) {
    for (let index = 0; index < absences; index++) {
      const type: TimeOffType = random.next() < 0.7 ? 'holiday' : random.pick(['sick', 'other'])
      const length = type === 'holiday' ? 1 + random.integer(5) : 1
      const startDate = addDaysISO(firstWeek, random.integer(weeks) * 7 + random.integer(5))
      const endDate = addDaysISO(startDate, length - 1)
      data.timeOff.push({
        ...scoped,
        id: randomUUID(),
        resourceId: resource.id,
        startDate,
        endDate,
        type,
        note: type === 'holiday' && random.next() < 0.3 ? 'Family visit' : null,
      })
      for (let offset = 0; offset < length; offset++) {
        unavailable.add(`${resource.id}|${addDaysISO(startDate, offset)}`)
      }
    }
  }

  // Each person-week holds a few bookings of one to five days, mostly on the projects running then.
  const perWeek = scale.allocations / (scale.people * weeks)
  const projectsOf = (week: ISODate) =>
    windows
      .filter((window) => window.start <= addDaysISO(week, 4) && window.end >= week)
      .map((window) => window.project)
  for (let week = 0; week < weeks; week++) {
    const monday = addDaysISO(firstWeek, week * 7)
    const running = projectsOf(monday)
    for (const resource of data.resources) {
      // A booking never starts on a day off, so it starts on one of the week's other days.
      const startDays = [0, 1, 2, 3, 4]
        .map((offset) => addDaysISO(monday, offset))
        .filter((date) => !isUnavailable(unavailable, resource.id, date))
      if (startDays.length === 0) continue
      const count = Math.floor(perWeek) + (random.next() < perWeek % 1 ? 1 : 0)
      for (let index = 0; index < count; index++) {
        const startDate = random.pick(startDays)
        const endDate = addDaysISO(startDate, random.integer(5 - (getWeekday(startDate) - 1)))
        const onProject = running.length > 0 && random.next() < 0.8
        const project = onProject ? random.pick(running) : null
        const activity = project
          ? random.pick(data.activities.filter((row) => row.projectId === project.id))
          : random.pick(studioActivities)
        const past = endDate < thisWeek
        const status: AllocationStatus = past
          ? random.next() < 0.6
            ? 'completed'
            : 'confirmed'
          : random.next() < 0.75
            ? 'confirmed'
            : 'tentative'
        data.allocations.push({
          ...NULLABLE_FIELDS.allocations,
          ...scoped,
          id: randomUUID(),
          resourceId: resource.id,
          activityId: activity.id,
          projectId:
            activity.kind === 'allProjects' && running.length > 0 ? random.pick(running).id : null,
          startDate,
          endDate,
          hoursPerDay: random.pick(hours),
          status,
          note: random.next() < 0.1 ? 'Check scope with the client lead' : null,
          task: random.next() < 0.1 ? 'Review round' : null,
        })
      }
    }
  }
  return { data, companyId, unavailable, thisWeek }
}

/** Whether `resourceId` is away, or the company closed, on `date`. */
export function isUnavailable(unavailable: Set<string>, resourceId: string, date: ISODate) {
  return unavailable.has(`${resourceId}|${date}`) || unavailable.has(`*|${date}`)
}
