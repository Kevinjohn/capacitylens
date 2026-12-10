import { NULLABLE_FIELDS } from '../../types/nullableFields.js'
import type { Activity, AppData } from '../../types/entities.js'
import { SEED_TIMESTAMP, STUDIO } from './constants.js'

type DemoWork = Pick<AppData, 'clients' | 'projects' | 'phases' | 'activities'>

const stamp = { companyId: STUDIO, createdAt: SEED_TIMESTAMP, updatedAt: SEED_TIMESTAMP }

// With the fixture's Queen Consolidated (Project Watchtower) and LexCorp (Metropolis Rebrand), the
// studio has four active clients and seven active projects: Queen Consolidated owns three, S.T.A.R.
// Labs' project hides behind a code name and the Daily Planet keeps one archived project.
const CLIENTS: readonly (readonly [id: string, name: string, color: string])[] = [
  ['c-star-labs', 'S.T.A.R. Labs', '#edae1b'],
  ['c-daily-planet', 'Daily Planet', '#1b4f98'],
]

const PROJECTS: readonly (readonly [
  id: string,
  name: string,
  clientId: string,
  color: string,
  extra?: Partial<AppData['projects'][number]>,
])[] = [
  ['p-queen-app', 'Star City Mobile App', 'c-acme', '#e65621'],
  ['p-queen-retainer', 'Queen Consolidated Retainer', 'c-acme', '#9c1616'],
  [
    'p-star-labs',
    'Particle Accelerator Relaunch',
    'c-star-labs',
    '#a5780d',
    { isPrivate: true, codeName: 'Tachyon' },
  ],
  ['p-planet-web', 'Newsroom Redesign', 'c-daily-planet', '#76a5e7'],
  ['p-planet-pitch', 'Podcast Network Pitch', 'c-daily-planet', '#947ae3'],
  [
    'p-planet-election',
    'Election Night Microsite',
    'c-daily-planet',
    '#bed4f4',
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
  ['t-app-design', 'App Design', 'p-queen-app', 'ph-app-design'],
  ['t-app-build', 'App Build', 'p-queen-app', 'ph-app-build'],
  ['t-app-qa', 'Device Testing', 'p-queen-app', 'ph-app-qa'],
  ['t-retainer', 'Support & Maintenance', 'p-queen-retainer'],
  ['t-standup', 'Weekly Client Standup', 'p-queen-retainer'],
  ['t-brand-campaign', 'Launch Campaign', 'p-brand'],
  ['t-star-platform', 'Platform Build', 'p-star-labs'],
  ['t-star-data', 'Data Pipeline', 'p-star-labs'],
  ['t-planet-ux', 'Newsroom UX', 'p-planet-web'],
  ['t-planet-cms', 'CMS Build', 'p-planet-web'],
  ['t-pitch-concepts', 'Pitch Concepts', 'p-planet-pitch'],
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
  ['t-delivery', 'Delivery Management', 'allProjects'],
  ['t-code-review', 'Code Review', 'allProjects'],
  ['t-qa-review', 'QA Review', 'allProjects'],
]

/** Fresh demo clients, projects, phases and activities, added to the fixture studio's own. */
export function createDemoWork(): DemoWork {
  return {
    clients: CLIENTS.map(([id, name, color]) => ({
      ...NULLABLE_FIELDS.clients,
      ...stamp,
      id,
      name,
      color,
    })),
    projects: PROJECTS.map(([id, name, clientId, color, extra]) => ({
      ...NULLABLE_FIELDS.projects,
      ...stamp,
      id,
      name,
      clientId,
      color,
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
