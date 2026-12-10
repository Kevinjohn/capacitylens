import { NULLABLE_FIELDS } from '../../types/nullableFields.js'
import type { Allocation, AppData, TimeOff } from '../../types/entities.js'
import { SEED_TIMESTAMP, SEED_WEEK, STUDIO } from './constants.js'
import { seedDay } from './demoDays.js'

/** A day as [weeks after the seed week, weekday with 1 = Monday]. */
type Day = readonly [week: number, weekday: number]

type BookingExtra = Partial<
  Pick<Allocation, 'status' | 'projectId' | 'seriesId' | 'task' | 'note' | 'ignoreWorkingDays'>
>

type Booking = readonly [
  resourceId: string,
  activityId: string,
  from: Day,
  to: Day,
  hoursPerDay: number,
  extra?: BookingExtra,
]

const tentative = { status: 'tentative' } as const

// Nine weeks of studio work, from the week before the seed week to seven weeks after it. Work that
// ended before the seed week is completed; pitch and pipeline work two to four weeks out is
// tentative. Next week (week 1) has over-allocated leads (Courtney Whitmore, Ralph Dibny, Alan
// Scott), half-booked people (Rachel Roth, Jesse Quick, Mari McCabe) and two people on the bench
// (Garfield Logan, Billy Batson).
const BOOKINGS: readonly Booking[] = [
  // Project Management
  ['r-renee-montoya', 't-workshop', [-1, 1], [-1, 2], 6, { projectId: 'p-acme' }],
  ['r-renee-montoya', 't-workshop', [0, 1], [0, 3], 4, { projectId: 'p-star-labs' }],
  ['r-renee-montoya', 't-admin', [1, 1], [1, 5], 2, { task: 'Quarterly planning' }],
  ['r-renee-montoya', 't-pitch-prep', [2, 1], [3, 5], 4, tentative],
  ['r-helena-bertinelli', 't-delivery', [-1, 1], [7, 5], 4, { projectId: 'p-acme' }],
  ['r-helena-bertinelli', 't-delivery', [0, 1], [7, 5], 3, { projectId: 'p-queen-app' }],
  ['r-jefferson-pierce', 't-delivery', [-1, 1], [6, 4], 5, { projectId: 'p-planet-web' }],
  ['r-jefferson-pierce', 't-admin', [0, 1], [1, 4], 2, { task: 'Resourcing plan' }],
  ['r-mia-dearden', 't-delivery', [0, 1], [5, 5], 3, { projectId: 'p-brand' }],
  ['r-mia-dearden', 't-delivery', [0, 1], [7, 5], 2],
  // Client Services (Carter Hall's weekly standup series is added below)
  ['r-carter-hall', 't-workshop', [1, 2], [1, 3], 4, { task: 'Client discovery sessions' }],
  ['r-carter-hall', 't-pitch-prep', [2, 1], [3, 5], 4, tentative],
  ['r-kendra-saunders', 't-retainer', [0, 1], [7, 5], 4],
  ['r-kendra-saunders', 't-pitch-prep', [2, 1], [2, 5], 4, tentative],
  // Creatives
  ['r-tyler', 't-design-system', [2, 1], [3, 5], 4],
  ['r-courtney-whitmore', 't-brand', [-1, 1], [0, 5], 8],
  ['r-courtney-whitmore', 't-watch-design', [1, 1], [1, 5], 6],
  [
    'r-courtney-whitmore',
    't-design',
    [1, 1],
    [1, 5],
    4,
    { projectId: 'p-planet-web', note: 'Art direction for the newsroom pages' },
  ],
  ['r-courtney-whitmore', 't-brand-campaign', [3, 1], [5, 5], 6],
  ['r-beatriz-da-costa', 't-watch-design', [0, 1], [1, 5], 8, { task: 'Dashboard screens' }],
  ['r-beatriz-da-costa', 't-app-design', [2, 1], [3, 5], 6],
  ['r-tora-olafsdotter', 't-planet-ux', [-1, 1], [1, 5], 8],
  ['r-tora-olafsdotter', 't-pitch-concepts', [2, 1], [3, 5], 6, tentative],
  ['r-jimmy-olsen', 't-design', [-1, 1], [1, 5], 6, { projectId: 'p-brand' }],
  ['r-jimmy-olsen', 't-brand-campaign', [2, 1], [4, 5], 8, { task: 'Launch film edit' }],
  ['r-harleen-quinzel', 't-brand', [-1, 1], [-1, 5], 8, { task: 'Campaign illustrations' }],
  ['r-kory-anders', 't-app-design', [-1, 2], [1, 5], 8],
  ['r-kory-anders', 't-design-system', [2, 2], [4, 5], 4],
  ['r-rachel-roth', 't-brand', [0, 1], [2, 5], 4, { task: 'Brand voice guide' }],
  ['r-rachel-roth', 't-planet-cms', [3, 1], [4, 5], 4],
  // Front-End Dev
  ['r-nike', 't-watch-build', [1, 1], [4, 5], 8],
  ['r-nike', 't-watch-qa', [5, 1], [5, 5], 4, { task: 'Fix regression findings' }],
  ['r-alex', 't-app-build', [2, 1], [4, 3], 8],
  ['r-ralph-dibny', 't-wires', [-1, 1], [-1, 5], 4, { task: 'Technical spikes' }],
  ['r-ralph-dibny', 't-watch-build', [0, 1], [4, 5], 8],
  ['r-ralph-dibny', 't-code-review', [1, 1], [1, 5], 3],
  ['r-jessica-cruz', 't-watch-build', [0, 1], [3, 5], 8, { task: 'Navigation and search' }],
  ['r-kyle-rayner', 't-app-build', [2, 1], [6, 5], 8],
  ['r-jesse-quick', 't-star-platform', [-1, 1], [3, 5], 6],
  ['r-garfield-logan', 't-planet-ux', [-1, 1], [0, 5], 8],
  ['r-garfield-logan', 't-planet-cms', [2, 1], [5, 5], 8],
  [
    'r-cassandra-cain',
    't-code-review',
    [0, 1],
    [1, 3],
    4,
    { projectId: 'p-acme', task: 'Accessibility audit' },
  ],
  ['r-cassandra-cain', 't-planet-cms', [3, 1], [5, 5], 6],
  ['r-stephanie-brown', 't-training', [1, 1], [1, 3], 8, { note: 'First week: studio setup' }],
  ['r-stephanie-brown', 't-watch-build', [1, 4], [4, 5], 6],
  // Back-end Engineer
  ['r-alan-scott', 't-star-platform', [-1, 1], [7, 5], 6],
  ['r-alan-scott', 't-watch-api', [1, 1], [2, 5], 4, { task: 'Auth service review' }],
  ['r-jonn-jonzz', 't-star-data', [0, 1], [5, 5], 8],
  ['r-ray-palmer', 't-watch-api', [0, 1], [4, 5], 8],
  ['r-michael-holt', 't-star-platform', [-1, 1], [1, 5], 4],
  ['r-michael-holt', 't-app-build', [2, 1], [6, 5], 8],
  ['r-ted-grant', 't-retainer', [0, 1], [1, 4], 4],
  ['r-ted-grant', 't-planet-cms', [2, 1], [5, 4], 8],
  ['r-jay-garrick', 't-retainer', [-1, 1], [3, 5], 4],
  ['r-jay-garrick', 't-code-review', [0, 1], [1, 5], 2],
  ['r-ryan-choi', 't-star-data', [-1, 1], [5, 5], 8],
  ['r-john-stewart', 't-star-platform', [0, 1], [2, 5], 8],
  ['r-john-stewart', 't-watch-launch', [6, 1], [6, 5], 8, { note: 'Release night on call' }],
  ['r-billy-batson', 't-watch-api', [-1, 1], [0, 5], 6],
  ['r-billy-batson', 't-app-build', [3, 1], [6, 5], 6],
  // QA
  ['r-linda-park', 't-qa-review', [0, 1], [2, 5], 4, { projectId: 'p-planet-web' }],
  ['r-linda-park', 't-watch-qa', [4, 1], [5, 5], 8],
  ['r-vic-sage', 't-qa-review', [0, 1], [3, 5], 6, { projectId: 'p-star-labs' }],
  ['r-vic-sage', 't-app-qa', [6, 1], [7, 5], 8],
  ['r-cissie-king-jones', 't-qa-review', [0, 1], [1, 5], 4, { task: 'Test plan' }],
  ['r-cissie-king-jones', 't-watch-qa', [3, 1], [5, 5], 8],
  // Marketing
  ['r-pam', 't-brand-campaign', [3, 1], [5, 5], 6],
  ['r-mari-mccabe', 't-pitch-prep', [1, 1], [1, 5], 4],
  ['r-mari-mccabe', 't-brand-campaign', [2, 1], [5, 5], 6],
  // Placeholders
  ['r-ph-senior-fe', 't-app-build', [3, 1], [6, 5], 8, tentative],
  ['r-ph-creative', 't-pitch-concepts', [2, 1], [4, 5], 8, tentative],
  // Partner studios carry spans only, no hours.
  ['r-ext-justice-society', 't-brand-campaign', [3, 1], [5, 5], 0, { task: 'Launch film shoot' }],
  ['r-ext-justice-society', 't-watch-launch', [6, 1], [6, 5], 0, tentative],
  ['r-ext-doom-patrol', 't-watch-qa', [4, 1], [5, 5], 0, { task: 'Cross-browser testing' }],
  ['r-ext-doom-patrol', 't-app-qa', [6, 1], [7, 5], 0, tentative],
]

/** Carter Hall's two-hour Monday standup with Queen Consolidated, one repeat series. */
const STANDUPS: readonly Booking[] = Array.from({ length: 9 }, (_, index) => {
  const monday: Day = [index - 1, 1]
  return [
    'r-carter-hall',
    't-standup',
    monday,
    monday,
    2,
    { seriesId: 'series-queen-standup', note: 'Weekly status call' },
  ]
})

const TIME_OFF: readonly (readonly [
  resourceId: string,
  from: Day,
  to: Day,
  type: TimeOff['type'],
  note: string | null,
])[] = [
  ['r-helena-bertinelli', [3, 1], [3, 5], 'holiday', 'Family holiday'],
  ['r-beatriz-da-costa', [2, 5], [3, 1], 'holiday', 'Long weekend'],
  ['r-jessica-cruz', [0, 2], [0, 3], 'sick', null],
  ['r-ted-grant', [4, 1], [4, 2], 'unpaid', 'Moving house'],
  ['r-cassandra-cain', [1, 4], [1, 5], 'other', 'Accessibility conference'],
  ['r-linda-park', [5, 3], [5, 3], 'other', 'Training day'],
]

const stamp = { companyId: STUDIO, createdAt: SEED_TIMESTAMP, updatedAt: SEED_TIMESTAMP }

/** Fresh demo allocations and time off, added to the fixture studio's own. */
export function createDemoSchedule(): Pick<AppData, 'allocations' | 'timeOff'> {
  const counts = new Map<string, number>()
  const allocations = [...BOOKINGS, ...STANDUPS].map(
    ([resourceId, activityId, from, to, hoursPerDay, extra]): Allocation => {
      const count = (counts.get(resourceId) ?? 0) + 1
      counts.set(resourceId, count)
      const endDate = seedDay(...to)
      return {
        ...NULLABLE_FIELDS.allocations,
        ...stamp,
        id: `a-demo-${resourceId.slice(2)}-${count}`,
        resourceId,
        activityId,
        startDate: seedDay(...from),
        endDate,
        hoursPerDay,
        status: endDate < SEED_WEEK ? 'completed' : 'confirmed',
        ...extra,
      }
    }
  )
  const timeOff = TIME_OFF.map(([resourceId, from, to, type, note], index): TimeOff => ({
    ...stamp,
    id: `to-demo-${index + 1}`,
    resourceId,
    startDate: seedDay(...from),
    endDate: seedDay(...to),
    type,
    note,
  }))
  return { allocations, timeOff }
}
