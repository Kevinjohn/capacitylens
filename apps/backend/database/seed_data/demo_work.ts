import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import type { Activity, AppData, Client, Project } from '@capacitylens/shared/types/entities'
import { NEUTRAL_COLOR } from '@capacitylens/shared/lib/color'
import { SEED_TIMESTAMP, STUDIO } from '#database/seed_data/constants'

type DemoWork = Pick<AppData, 'clients' | 'projects' | 'phases' | 'activities'>

const stamp = { companyId: STUDIO, createdAt: SEED_TIMESTAMP, updatedAt: SEED_TIMESTAMP }

// With the fixture's Queen Consolidated (Project Watchtower) and LexCorp (Metropolis Rebrand), the
// studio has four active clients and seven active projects: Queen Consolidated owns three, S.T.A.R.
// Labs' project hides behind a code name and the Daily Planet keeps one archived project.
const CLIENTS: readonly (readonly [id: string, name: string])[] = [
  ['c-star-labs', 'S.T.A.R. Labs'],
  ['c-daily-planet', 'Daily Planet'],
]

// One colour per client: a schedule bar takes its project's colour, so every project wears its
// client's and the schedule reads by client rather than as one colour per project.
const CLIENT_COLORS: Readonly<Record<string, string>> = {
  'c-acme': '#da2d92',
  'c-globex': '#34c7d4',
  'c-star-labs': '#edae1b',
  'c-daily-planet': '#2d75da',
}

const PROJECTS: readonly (readonly [
  id: string,
  name: string,
  clientId: string,
  extra?: Partial<AppData['projects'][number]>,
])[] = [
  ['p-queen-app', 'Star City Mobile App', 'c-acme'],
  ['p-queen-retainer', 'Queen Consolidated Retainer', 'c-acme'],
  [
    'p-star-labs',
    'Particle Accelerator Relaunch',
    'c-star-labs',
    { isPrivate: true, codeName: 'Tachyon' },
  ],
  ['p-planet-web', 'Newsroom Redesign', 'c-daily-planet'],
  ['p-planet-pitch', 'Podcast Network Pitch', 'c-daily-planet'],
  [
    'p-planet-election',
    'Election Night Microsite',
    'c-daily-planet',
    { archivedAt: SEED_TIMESTAMP },
  ],
]

// Project Watchtower runs Discovery → Design → Build → QA → Launch; the fixture owns Discovery
// and Build. The app runs Design → Build → QA.
const PHASES: readonly (readonly [id: string, name: string, projectId: string])[] = [
  ['ph-design', 'Design', 'p-acme'],
  ['ph-qa', 'QA', 'p-acme'],
  ['ph-launch', 'Launch', 'p-acme'],
  ['ph-app-design', 'Design', 'p-queen-app'],
  ['ph-app-build', 'Build', 'p-queen-app'],
  ['ph-app-qa', 'QA', 'p-queen-app'],
]

const PROJECT_ACTIVITIES: readonly (readonly [
  id: string,
  name: string,
  projectId: string,
  phaseId?: string,
])[] = [
  ['t-watch-design', 'UI Design', 'p-acme', 'ph-design'],
  ['t-watch-build', 'Front-End Build', 'p-acme', 'ph-build'],
  ['t-watch-api', 'API Integration', 'p-acme', 'ph-build'],
  ['t-watch-qa', 'Regression Testing', 'p-acme', 'ph-qa'],
  ['t-watch-launch', 'Launch Support', 'p-acme', 'ph-launch'],
  ['t-watch-comms', 'Launch Comms', 'p-acme', 'ph-launch'],
  ['t-app-design', 'App Design', 'p-queen-app', 'ph-app-design'],
  ['t-app-build', 'App Build', 'p-queen-app', 'ph-app-build'],
  ['t-app-qa', 'Device Testing', 'p-queen-app', 'ph-app-qa'],
  ['t-retainer', 'Support & Maintenance', 'p-queen-retainer'],
  ['t-standup', 'Weekly Client Standup', 'p-queen-retainer'],
  ['t-brand-campaign', 'Launch Campaign', 'p-brand'],
  ['t-star-platform', 'Platform Build', 'p-star-labs'],
  ['t-star-data', 'Data Pipeline', 'p-star-labs'],
  ['t-star-qa', 'Acceptance Testing', 'p-star-labs'],
  ['t-planet-ux', 'Newsroom UX', 'p-planet-web'],
  ['t-planet-cms', 'CMS Build', 'p-planet-web'],
  ['t-planet-qa', 'Accessibility Testing', 'p-planet-web'],
  ['t-pitch-concepts', 'Pitch Concepts', 'p-planet-pitch'],
  ['t-pitch-deck', 'Pitch Deck', 'p-planet-pitch'],
]

/** Project-less activities beyond the fixture's Admin / Internal, Design and Workshop. */
const SHARED_ACTIVITIES: readonly (readonly [
  id: string,
  name: string,
  kind: Exclude<Activity['kind'], 'project'>,
])[] = [
  ['t-pitch-prep', 'Pitch Prep', 'internal'],
  ['t-design-system', 'Design System', 'internal'],
  ['t-training', 'Training', 'internal'],
  ['t-studio-marketing', 'Studio Marketing', 'internal'],
  ['t-delivery', 'Delivery Management', 'allProjects'],
  ['t-code-review', 'Code Review', 'allProjects'],
  ['t-qa-review', 'QA Review', 'allProjects'],
  ['t-architecture', 'Architecture', 'allProjects'],
  ['t-account', 'Account Management', 'allProjects'],
]

/** The studio's clients and projects in their client's colour; other companies' rows unchanged. */
export function matchClientColors<Row extends Client | Project>(row: Row): Row {
  const color = CLIENT_COLORS['clientId' in row ? row.clientId : row.id]
  return color && row.companyId === STUDIO ? { ...row, color } : row
}

/** Fresh demo clients, projects, phases and activities, added to the fixture studio's own. */
export function createDemoWork(): DemoWork {
  return {
    clients: CLIENTS.map(([id, name]) => ({
      ...NULLABLE_FIELDS.clients,
      ...stamp,
      id,
      name,
      color: CLIENT_COLORS[id] ?? NEUTRAL_COLOR,
    })),
    projects: PROJECTS.map(([id, name, clientId, extra]) => ({
      ...NULLABLE_FIELDS.projects,
      ...stamp,
      id,
      name,
      clientId,
      color: CLIENT_COLORS[clientId] ?? NEUTRAL_COLOR,
      ...extra,
    })),
    phases: PHASES.map(([id, name, projectId]) => ({ ...stamp, id, name, projectId })),
    activities: [
      ...PROJECT_ACTIVITIES.map(([id, name, projectId, phaseId]) => ({
        ...NULLABLE_FIELDS.activities,
        ...stamp,
        id,
        name,
        kind: 'project' as const,
        projectId,
        phaseId: phaseId ?? null,
      })),
      ...SHARED_ACTIVITIES.map(([id, name, kind]) => ({
        ...NULLABLE_FIELDS.activities,
        ...stamp,
        id,
        name,
        kind,
      })),
    ],
  }
}
