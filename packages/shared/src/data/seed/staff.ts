import { NULLABLE_FIELDS } from '../../types/nullableFields.js'
import type { AppData } from '../../types/entities.js'
import { addDaysISO } from '../../lib/dateMath.js'
import { SEED_TIMESTAMP, SEED_WEEK, STUDIO } from './constants.js'

type StaffDiscipline = 'd-pm' | 'd-cs' | 'd-design' | 'd-dev' | 'd-backend' | 'd-copy'

// The demo studio's six disciplines, in display order. Three keep the fixture seed's ids under
// their demo names; a person's colour derives from their discipline's colour.
const DEMO_DISCIPLINES: readonly (readonly [id: StaffDiscipline, name: string, color: string])[] = [
  ['d-pm', 'Project Management', '#5c34d4'],
  ['d-cs', 'Client Services', '#da2d92'],
  ['d-design', 'Creatives', '#2d75da'],
  ['d-dev', 'Front-End Dev', '#3ace6b'],
  ['d-backend', 'Back-end Engineer', '#1f8a93'],
  ['d-copy', 'Marketing', '#ed841b'],
]

const DISCIPLINE_COLORS = Object.fromEntries(
  DEMO_DISCIPLINES.map(([id, , color]) => [id, color])
) as Record<StaffDiscipline, string>

/** Activities each discipline is booked on, in rotation. */
const STAFF_ACTIVITIES: Readonly<Record<StaffDiscipline, readonly string[]>> = {
  'd-pm': ['t-workshop', 't-admin'],
  'd-cs': ['t-admin', 't-workshop'],
  'd-design': ['t-visual', 't-brand', 't-design'],
  'd-dev': ['t-cms', 't-wires'],
  'd-backend': ['t-cms'],
  'd-copy': ['t-brand'],
}

// The studio's permanent team beyond the four scenario people in resources.ts: Project
// Management 4, Client Services 2, Creatives 8, Front-End Dev 9, Back-end Engineer 9 and
// Marketing 2 in total, so the people lists run past one page.
const STAFF: readonly (readonly [id: string, name: string, jobTitle: string, StaffDiscipline])[] = [
  ['r-renee-montoya', 'Renee Montoya', 'Delivery Director', 'd-pm'],
  ['r-helena-bertinelli', 'Helena Bertinelli', 'Senior Project Manager', 'd-pm'],
  ['r-jefferson-pierce', 'Jefferson Pierce', 'Project Manager', 'd-pm'],
  ['r-mia-dearden', 'Mia Dearden', 'Project Coordinator', 'd-pm'],
  ['r-carter-hall', 'Carter Hall', 'Client Partner', 'd-cs'],
  ['r-kendra-saunders', 'Kendra Saunders', 'Account Director', 'd-cs'],
  ['r-courtney-whitmore', 'Courtney Whitmore', 'Art Director', 'd-design'],
  ['r-beatriz-da-costa', 'Beatriz da Costa', 'Senior Designer', 'd-design'],
  ['r-tora-olafsdotter', 'Tora Olafsdotter', 'UX Designer', 'd-design'],
  ['r-jimmy-olsen', 'Jimmy Olsen', 'Motion Designer', 'd-design'],
  ['r-harleen-quinzel', 'Harleen Quinzel', 'Illustrator', 'd-design'],
  ['r-kory-anders', 'Kory Anders', 'Designer', 'd-design'],
  ['r-rachel-roth', 'Rachel Roth', 'Copywriter', 'd-design'],
  ['r-wally-west', 'Wally West', 'Lead Front-End Developer', 'd-dev'],
  ['r-jessica-cruz', 'Jessica Cruz', 'Senior Front-End Developer', 'd-dev'],
  ['r-kyle-rayner', 'Kyle Rayner', 'Front-End Developer', 'd-dev'],
  ['r-jesse-quick', 'Jesse Quick', 'Front-End Developer', 'd-dev'],
  ['r-garfield-logan', 'Garfield Logan', 'Front-End Developer', 'd-dev'],
  ['r-cassandra-cain', 'Cassandra Cain', 'Accessibility Developer', 'd-dev'],
  ['r-stephanie-brown', 'Stephanie Brown', 'Junior Front-End Developer', 'd-dev'],
  ['r-alan-scott', 'Alan Scott', 'Lead Back-end Engineer', 'd-backend'],
  ['r-jonn-jonzz', "J'onn J'onzz", 'Staff Engineer', 'd-backend'],
  ['r-ray-palmer', 'Ray Palmer', 'Senior Back-end Engineer', 'd-backend'],
  ['r-michael-holt', 'Michael Holt', 'Senior Back-end Engineer', 'd-backend'],
  ['r-ted-grant', 'Ted Grant', 'Back-end Engineer', 'd-backend'],
  ['r-jay-garrick', 'Jay Garrick', 'Back-end Engineer', 'd-backend'],
  ['r-ryan-choi', 'Ryan Choi', 'Back-end Engineer', 'd-backend'],
  ['r-john-stewart', 'John Stewart', 'Platform Engineer', 'd-backend'],
  ['r-billy-batson', 'Billy Batson', 'Junior Back-end Engineer', 'd-backend'],
  ['r-mari-mccabe', 'Mari McCabe', 'Marketing Manager', 'd-copy'],
]

const HOURS = [8, 6, 8, 4, 8, 7] as const

/**
 * The fixture seed grown into the disposable demo's studio: six disciplines and 34 people, each
 * with one booking staggered across the seed fortnight. Tests keep using the smaller fixture.
 */
export function withDemoStaff(data: AppData): AppData {
  const disciplines = DEMO_DISCIPLINES.map(([id, name, color], sortOrder) => ({
    id,
    companyId: STUDIO,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    name,
    color,
    sortOrder,
  }))
  const staff: AppData['resources'] = STAFF.map(([id, name, jobTitle, disciplineId]) => ({
    ...NULLABLE_FIELDS.resources,
    id,
    companyId: STUDIO,
    createdAt: SEED_TIMESTAMP,
    updatedAt: SEED_TIMESTAMP,
    kind: 'person',
    name,
    jobTitle,
    disciplineId,
    employmentType: 'permanent',
    engagement: 'studio',
    workingHoursPerDay: 8,
    workingDays: [1, 2, 3, 4, 5],
    halfDays: [],
    color: DISCIPLINE_COLORS[disciplineId],
  }))
  const bookings: AppData['allocations'] = STAFF.map(([id, , , disciplineId], index) => {
    const activities = STAFF_ACTIVITIES[disciplineId]
    const startDate = addDaysISO(SEED_WEEK, index % 3)
    return {
      ...NULLABLE_FIELDS.allocations,
      id: `a-${id.slice(2)}-1`,
      companyId: STUDIO,
      createdAt: SEED_TIMESTAMP,
      updatedAt: SEED_TIMESTAMP,
      resourceId: id,
      activityId: activities[index % activities.length] ?? 't-admin',
      startDate,
      endDate: addDaysISO(startDate, 3 + (index % 7)),
      hoursPerDay: HOURS[index % HOURS.length] ?? 8,
      status: index % 5 === 4 ? 'tentative' : 'confirmed',
    }
  })
  return {
    ...data,
    disciplines: [...disciplines, ...data.disciplines.filter((row) => row.companyId !== STUDIO)],
    resources: [...data.resources, ...staff],
    allocations: [...data.allocations, ...bookings],
  }
}
