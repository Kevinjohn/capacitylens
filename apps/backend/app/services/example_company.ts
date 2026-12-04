import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import type {
  AppData,
  Discipline,
  ID,
  ISODate,
  ISOTimestamp,
  Weekday,
} from '@capacitylens/shared/types/entities'
import { createId } from '@capacitylens/shared/lib/id'
import { addDaysISO, startOfWeekISO } from '@capacitylens/shared/lib/dateMath'

// One small company's worth of rows a new owner can add to an empty company: just enough to see a
// schedule working (two people, a client, a project, a few bookings) and small enough to read at a
// glance. Rows are ordinary rows with fresh ids; nothing marks them as example data, so deleting them
// leaves no trace. Names follow the comic-book rule for invented people (DC universe).

/**
 * Contains the company rows created for a new company’s example schedule.
 */
export type ExampleCompanyData = Pick<
  AppData,
  | 'disciplines'
  | 'resources'
  | 'clients'
  | 'projects'
  | 'phases'
  | 'activities'
  | 'allocations'
  | 'timeOff'
>

/**
 * Supplies the company and calendar details used to create the example schedule.
 */
export interface ExampleCompanyInput {
  companyId: ID
  /** Any date in the week the schedule should open on, in the company's own time zone. */
  referenceDate: ISODate
  /** The company's first weekday; defaults to Monday. The example bookings sit inside that week. */
  weekStartsOn?: 0 | 1
  /** Timestamp for generated rows. */
  now: ISOTimestamp
}

type Stamp = { companyId: ID; createdAt: ISOTimestamp; updatedAt: ISOTimestamp }
const WORKING_DAYS: Weekday[] = [1, 2, 3, 4, 5]

/** Total number of rows in a generated set, for callers that report or assert what was added. */
export function countExampleRows(data: ExampleCompanyData): number {
  return Object.values(data).reduce((total, rows) => total + rows.length, 0)
}

function buildDisciplines(stamp: Stamp) {
  return {
    design: {
      ...NULLABLE_FIELDS.disciplines,
      id: createId(),
      name: 'Design',
      color: '#2d75da',
      sortOrder: 0,
      ...stamp,
    },
    development: {
      ...NULLABLE_FIELDS.disciplines,
      id: createId(),
      name: 'Development',
      color: '#3ace6b',
      sortOrder: 1,
      ...stamp,
    },
  }
}

// A person inherits their discipline colour so example data obeys the same rule as ordinary resource writes.
function buildPerson(
  stamp: Stamp,
  discipline: Discipline,
  who: { name: string; jobTitle: string }
) {
  return {
    ...NULLABLE_FIELDS.resources,
    id: createId(),
    kind: 'person' as const,
    ...who,
    disciplineId: discipline.id,
    employmentType: 'permanent' as const,
    engagement: 'studio' as const,
    workingHoursPerDay: 8,
    workingDays: [...WORKING_DAYS],
    halfDays: [],
    color: discipline.color ?? '#2d75da',
    ...stamp,
  }
}

function buildWork(stamp: Stamp) {
  const client = {
    ...NULLABLE_FIELDS.clients,
    id: createId(),
    name: 'Queen Consolidated',
    color: '#e02727',
    ...stamp,
  }
  const project = {
    ...NULLABLE_FIELDS.projects,
    id: createId(),
    name: 'Star City Website',
    clientId: client.id,
    color: '#da2d92',
    ...stamp,
  }
  const phase = { id: createId(), name: 'Discovery', projectId: project.id, ...stamp }
  const projectActivity = { projectId: project.id, kind: 'project' as const, ...stamp }
  return {
    client,
    project,
    phase,
    wireframes: {
      ...NULLABLE_FIELDS.activities,
      id: createId(),
      name: 'Wireframes',
      phaseId: phase.id,
      ...projectActivity,
    },
    build: { ...NULLABLE_FIELDS.activities, id: createId(), name: 'Build', ...projectActivity },
    admin: {
      ...NULLABLE_FIELDS.activities,
      id: createId(),
      name: 'Admin',
      kind: 'internal' as const,
      ...stamp,
    },
  }
}

interface BookingSpec {
  resourceId: ID
  activityId: ID
  /** First and last working day of the fortnight, counting this week's Monday as 0. */
  days: [number, number]
  hoursPerDay: number
  status: 'confirmed' | 'tentative'
}

interface BuildBookingsInput {
  stamp: Stamp
  buildWorkday: (day: number) => ISODate
  dickId: ID
  barbaraId: ID
  work: ReturnType<typeof buildWork>
}

function buildBookings({ stamp, buildWorkday, dickId, barbaraId, work }: BuildBookingsInput) {
  const createBooking = ({ days, ...rest }: BookingSpec) => ({
    ...NULLABLE_FIELDS.allocations,
    id: createId(),
    startDate: buildWorkday(days[0]),
    endDate: buildWorkday(days[1]),
    ...rest,
    ...stamp,
  })
  const createDickBooking = (spec: Omit<BookingSpec, 'resourceId'>) =>
    createBooking({ resourceId: dickId, ...spec })
  return [
    createDickBooking({
      activityId: work.wireframes.id,
      days: [0, 3],
      hoursPerDay: 8,
      status: 'confirmed',
    }),
    createDickBooking({
      activityId: work.admin.id,
      days: [4, 4],
      hoursPerDay: 4,
      status: 'confirmed',
    }),
    createDickBooking({
      activityId: work.wireframes.id,
      days: [5, 7],
      hoursPerDay: 6,
      status: 'tentative',
    }),
    createBooking({
      resourceId: barbaraId,
      activityId: work.build.id,
      days: [1, 6],
      hoursPerDay: 6,
      status: 'confirmed',
    }),
  ]
}

/** Build one company's example rows with fresh ids and the shared timestamp `now`. */
export function buildExampleCompany({
  companyId,
  referenceDate,
  weekStartsOn = 1,
  now,
}: ExampleCompanyInput): ExampleCompanyData {
  const weekStart = startOfWeekISO(referenceDate, weekStartsOn)
  const monday = weekStartsOn === 0 ? addDaysISO(weekStart, 1) : weekStart
  // Working day `n` of the fortnight, skipping the weekend between the two weeks.
  const buildWorkday = (n: number): ISODate => addDaysISO(monday, n + 2 * Math.floor(n / 5))
  const stamp = { companyId, createdAt: now, updatedAt: now }
  const { design, development } = buildDisciplines(stamp)
  const dick = buildPerson(stamp, design, { name: 'Dick Grayson', jobTitle: 'Designer' })
  const barbara = buildPerson(stamp, development, {
    name: 'Barbara Gordon',
    jobTitle: 'Developer',
  })
  const work = buildWork(stamp)

  return {
    disciplines: [design, development],
    resources: [dick, barbara],
    clients: [work.client],
    projects: [work.project],
    phases: [work.phase],
    activities: [work.wireframes, work.build, work.admin],
    allocations: buildBookings({
      stamp,
      buildWorkday,
      dickId: dick.id,
      barbaraId: barbara.id,
      work,
    }),
    timeOff: [
      {
        ...NULLABLE_FIELDS.timeOff,
        id: createId(),
        resourceId: barbara.id,
        startDate: buildWorkday(8),
        endDate: buildWorkday(9),
        type: 'holiday' as const,
        ...stamp,
      },
    ],
  }
}

/**
 * Reports whether a company's planning rows hold no user-created content (ignoring the built-in
 * Internal client).
 */
export function isCompanyEmptyOfUserContent(
  data: Pick<AppData, 'resources' | 'clients' | 'projects' | 'allocations'>
): boolean {
  return (
    data.resources.length === 0 &&
    data.clients.every((client) => client.builtin === true) &&
    data.projects.length === 0 &&
    data.allocations.length === 0
  )
}
