import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import type { AppData, Resource } from '@capacitylens/shared/types/entities'
import {
  buildExternalCapacityDefaults,
  buildPlaceholderCapacityDefaults,
} from '@capacitylens/shared/types/entities'
import { NEUTRAL_COLOR } from '@capacitylens/shared/lib/color'
import { SEED_TIMESTAMP, STUDIO } from '#database/seed_data/constants'
import { seedDay } from '#database/seed_data/demo_days'

type DemoDiscipline = 'd-pm' | 'd-cs' | 'd-design' | 'd-dev' | 'd-backend' | 'd-qa' | 'd-copy'

// The demo studio's seven disciplines, in display order. Three keep the fixture seed's ids under
// their demo names; a person's colour derives from their discipline's colour.
const DEMO_DISCIPLINES: readonly (readonly [id: DemoDiscipline, name: string, color: string])[] = [
  ['d-pm', 'Project Management', '#5c34d4'],
  ['d-cs', 'Client Services', '#da2d92'],
  ['d-design', 'Creatives', '#2d75da'],
  ['d-dev', 'Front-End Dev', '#3ace6b'],
  ['d-backend', 'Back-end Engineer', '#1f8a93'],
  ['d-qa', 'QA', '#9c3ace'],
  ['d-copy', 'Marketing', '#ed841b'],
]

const DISCIPLINE_COLORS: Readonly<Record<string, string>> = Object.fromEntries(
  DEMO_DISCIPLINES.map(([id, , color]) => [id, color])
)

/** One demo person: the fields that differ from a permanent, full-time studio member. */
type DemoPerson = Pick<Resource, 'id' | 'name' | 'jobTitle'> & {
  disciplineId: DemoDiscipline
} & Partial<
    Pick<
      Resource,
      | 'employmentType'
      | 'engagement'
      | 'workingHoursPerDay'
      | 'workingDays'
      | 'halfDays'
      | 'isFavourite'
      | 'firstAvailableDate'
      | 'lastAvailableDate'
      | 'archivedAt'
    >
  >

// The studio's people beyond the four fixture people (Bruce Wayne, Clark Kent, Diana Prince and
// Barry Allen): with them, Project Management 4, Client Services 2, Creatives 8, Front-End Dev 9,
// Back-end Engineer 9, QA 3 and Marketing 2 active people, plus two archived former freelancers.
const PEOPLE: readonly DemoPerson[] = [
  {
    id: 'r-renee-montoya',
    name: 'Renee Montoya',
    jobTitle: 'Delivery Director',
    disciplineId: 'd-pm',
    isFavourite: true,
  },
  {
    id: 'r-helena-bertinelli',
    name: 'Helena Bertinelli',
    jobTitle: 'Senior Project Manager',
    disciplineId: 'd-pm',
  },
  {
    id: 'r-jefferson-pierce',
    name: 'Jefferson Pierce',
    jobTitle: 'Project Manager',
    disciplineId: 'd-pm',
    workingDays: [1, 2, 3, 4],
  },
  {
    id: 'r-mia-dearden',
    name: 'Mia Dearden',
    jobTitle: 'Project Coordinator',
    disciplineId: 'd-pm',
    workingHoursPerDay: 6,
  },
  {
    id: 'r-carter-hall',
    name: 'Carter Hall',
    jobTitle: 'Client Partner',
    disciplineId: 'd-cs',
    isFavourite: true,
  },
  {
    id: 'r-kendra-saunders',
    name: 'Kendra Saunders',
    jobTitle: 'Account Director',
    disciplineId: 'd-cs',
    halfDays: [5],
  },
  {
    id: 'r-courtney-whitmore',
    name: 'Courtney Whitmore',
    jobTitle: 'Art Director',
    disciplineId: 'd-design',
    isFavourite: true,
  },
  {
    id: 'r-beatriz-da-costa',
    name: 'Beatriz da Costa',
    jobTitle: 'Senior Designer',
    disciplineId: 'd-design',
  },
  {
    id: 'r-tora-olafsdotter',
    name: 'Tora Olafsdotter',
    jobTitle: 'UX Designer',
    disciplineId: 'd-design',
    employmentType: 'freelancer',
  },
  {
    id: 'r-jimmy-olsen',
    name: 'Jimmy Olsen',
    jobTitle: 'Motion Designer',
    disciplineId: 'd-design',
    employmentType: 'freelancer',
    engagement: 'supplementary',
    firstAvailableDate: seedDay(-3, 1),
    lastAvailableDate: seedDay(4, 5),
  },
  {
    id: 'r-harleen-quinzel',
    name: 'Harleen Quinzel',
    jobTitle: 'Illustrator',
    disciplineId: 'd-design',
    employmentType: 'freelancer',
    engagement: 'supplementary',
    firstAvailableDate: seedDay(-6, 1),
    lastAvailableDate: seedDay(-1, 5),
  },
  {
    id: 'r-kory-anders',
    name: 'Kory Anders',
    jobTitle: 'Designer',
    disciplineId: 'd-design',
    workingDays: [2, 3, 4, 5],
  },
  { id: 'r-rachel-roth', name: 'Rachel Roth', jobTitle: 'Copywriter', disciplineId: 'd-design' },
  {
    id: 'r-ralph-dibny',
    name: 'Ralph Dibny',
    jobTitle: 'Lead Front-End Developer',
    disciplineId: 'd-dev',
  },
  {
    id: 'r-jessica-cruz',
    name: 'Jessica Cruz',
    jobTitle: 'Senior Front-End Developer',
    disciplineId: 'd-dev',
  },
  {
    id: 'r-kyle-rayner',
    name: 'Kyle Rayner',
    jobTitle: 'Front-End Developer',
    disciplineId: 'd-dev',
    employmentType: 'contractor',
    engagement: 'supplementary',
    firstAvailableDate: seedDay(2, 1),
  },
  {
    id: 'r-jesse-quick',
    name: 'Jesse Quick',
    jobTitle: 'Front-End Developer',
    disciplineId: 'd-dev',
  },
  {
    id: 'r-garfield-logan',
    name: 'Garfield Logan',
    jobTitle: 'Front-End Developer',
    disciplineId: 'd-dev',
  },
  {
    id: 'r-cassandra-cain',
    name: 'Cassandra Cain',
    jobTitle: 'Accessibility Developer',
    disciplineId: 'd-dev',
  },
  {
    id: 'r-stephanie-brown',
    name: 'Stephanie Brown',
    jobTitle: 'Junior Front-End Developer',
    disciplineId: 'd-dev',
    firstAvailableDate: seedDay(1, 1),
  },
  {
    id: 'r-alan-scott',
    name: 'Alan Scott',
    jobTitle: 'Lead Back-end Engineer',
    disciplineId: 'd-backend',
    isFavourite: true,
  },
  {
    id: 'r-jonn-jonzz',
    name: "J'onn J'onzz",
    jobTitle: 'Staff Engineer',
    disciplineId: 'd-backend',
  },
  {
    id: 'r-ray-palmer',
    name: 'Ray Palmer',
    jobTitle: 'Senior Back-end Engineer',
    disciplineId: 'd-backend',
  },
  {
    id: 'r-michael-holt',
    name: 'Michael Holt',
    jobTitle: 'Senior Back-end Engineer',
    disciplineId: 'd-backend',
  },
  {
    id: 'r-ted-grant',
    name: 'Ted Grant',
    jobTitle: 'Back-end Engineer',
    disciplineId: 'd-backend',
    workingDays: [1, 2, 3, 4],
  },
  {
    id: 'r-jay-garrick',
    name: 'Jay Garrick',
    jobTitle: 'Back-end Engineer',
    disciplineId: 'd-backend',
    halfDays: [5],
  },
  {
    id: 'r-ryan-choi',
    name: 'Ryan Choi',
    jobTitle: 'Back-end Engineer',
    disciplineId: 'd-backend',
    employmentType: 'contractor',
  },
  {
    id: 'r-john-stewart',
    name: 'John Stewart',
    jobTitle: 'Platform Engineer',
    disciplineId: 'd-backend',
  },
  {
    id: 'r-billy-batson',
    name: 'Billy Batson',
    jobTitle: 'Junior Back-end Engineer',
    disciplineId: 'd-backend',
  },
  { id: 'r-linda-park', name: 'Linda Park', jobTitle: 'QA Lead', disciplineId: 'd-qa' },
  {
    id: 'r-vic-sage',
    name: 'Vic Sage',
    jobTitle: 'QA Engineer',
    disciplineId: 'd-qa',
    employmentType: 'contractor',
  },
  {
    id: 'r-cissie-king-jones',
    name: 'Cissie King-Jones',
    jobTitle: 'Test Automation Engineer',
    disciplineId: 'd-qa',
  },
  {
    id: 'r-mari-mccabe',
    name: 'Mari McCabe',
    jobTitle: 'Marketing Manager',
    disciplineId: 'd-copy',
  },
  {
    id: 'r-roy-harper',
    name: 'Roy Harper',
    jobTitle: 'Motion Designer',
    disciplineId: 'd-design',
    employmentType: 'freelancer',
    engagement: 'supplementary',
    archivedAt: SEED_TIMESTAMP,
  },
  {
    id: 'r-donna-troy',
    name: 'Donna Troy',
    jobTitle: 'Copywriter',
    disciplineId: 'd-copy',
    employmentType: 'contractor',
    engagement: 'supplementary',
    archivedAt: SEED_TIMESTAMP,
  },
]

/** Unfilled roles, each bound to the project it is needed on. */
const PLACEHOLDERS: readonly (readonly [
  id: string,
  jobTitle: string,
  DemoDiscipline,
  projectId: string,
])[] = [
  ['r-ph-senior-fe', 'Senior Front-End Developer', 'd-dev', 'p-queen-app'],
  ['r-ph-creative', 'Concept Designer', 'd-design', 'p-planet-pitch'],
]

/** Partner studios: no capacity, a neutral colour and their own schedule band. */
const EXTERNALS: readonly (readonly [id: string, name: string, jobTitle: string])[] = [
  ['r-ext-justice-society', 'Justice Society', 'Video production partner'],
  ['r-ext-doom-patrol', 'Doom Patrol', 'Overflow QA partner'],
]

const stamp = { companyId: STUDIO, createdAt: SEED_TIMESTAMP, updatedAt: SEED_TIMESTAMP }

/** Fresh demo disciplines for the studio. */
export function createDemoDisciplines(): AppData['disciplines'] {
  return DEMO_DISCIPLINES.map(([id, name, color], sortOrder) => ({
    ...stamp,
    id,
    name,
    color,
    sortOrder,
  }))
}

/** The colour of a person or placeholder's discipline, or the row's own colour otherwise. */
export function matchDisciplineColor(resource: Resource): Resource {
  const color = resource.disciplineId ? DISCIPLINE_COLORS[resource.disciplineId] : undefined
  return color && resource.kind !== 'external' ? { ...resource, color } : resource
}

/** Fresh demo people, placeholders and partner studios for the studio. */
export function createDemoResources(): AppData['resources'] {
  const people = PEOPLE.map((person): Resource => ({
    ...NULLABLE_FIELDS.resources,
    ...stamp,
    kind: 'person',
    employmentType: 'permanent',
    engagement: 'studio',
    workingHoursPerDay: 8,
    ...person,
    workingDays: [...(person.workingDays ?? [1, 2, 3, 4, 5])],
    halfDays: [...(person.halfDays ?? [])],
    color: DISCIPLINE_COLORS[person.disciplineId] ?? NEUTRAL_COLOR,
  }))
  const placeholders = PLACEHOLDERS.map(([id, jobTitle, disciplineId, projectId]): Resource => ({
    ...NULLABLE_FIELDS.resources,
    ...stamp,
    ...buildPlaceholderCapacityDefaults(),
    id,
    kind: 'placeholder',
    jobTitle,
    disciplineId,
    projectId,
    employmentType: 'permanent',
    engagement: 'studio',
    workingHoursPerDay: 8,
    color: DISCIPLINE_COLORS[disciplineId] ?? NEUTRAL_COLOR,
  }))
  const externals = EXTERNALS.map(([id, name, jobTitle]): Resource => ({
    ...NULLABLE_FIELDS.resources,
    ...stamp,
    ...buildExternalCapacityDefaults(),
    id,
    kind: 'external',
    name,
    jobTitle,
    color: NEUTRAL_COLOR,
  }))
  return [...people, ...placeholders, ...externals]
}
