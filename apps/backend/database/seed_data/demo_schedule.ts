import { NULLABLE_FIELDS } from '@capacitylens/shared/types/nullableFields'
import type { Allocation, AppData, TimeOff } from '@capacitylens/shared/types/entities'
import { SEED_TIMESTAMP, SEED_WEEK, STUDIO } from '#database/seed_data/constants'
import { seedDay } from '#database/seed_data/demo_days'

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

// Nine weeks of studio work, from the week before the seed week to seven weeks after it, booked the
// way a studio works. A permanent person carries a main project for most of the day with a smaller
// thread beside it: finishing the last project, a pitch, review or internal work. Freelancers and
// contractors on a single engagement are booked onto it full time. Stints run a few days to three
// weeks, some days stay open and the plan thins out further ahead. Work that ended before the seed
// week is completed; pitch and pipeline work two to four weeks out is tentative. Next week (week 1)
// has over-allocated leads (Courtney Whitmore, Ralph Dibny, Alan Scott), part-booked people (Rachel
// Roth, Jesse Quick, Mari McCabe) and two people on the bench (Garfield Logan, Billy Batson).
const BOOKINGS: readonly Booking[] = [
  // Project Management: one project manager per project; the delivery director scopes and pitches
  ['r-renee-montoya', 't-workshop', [-1, 1], [-1, 2], 6, { projectId: 'p-acme' }],
  [
    'r-renee-montoya',
    't-workshop',
    [0, 1],
    [0, 2],
    4,
    { projectId: 'p-star-labs', task: 'Phase two scoping' },
  ],
  ['r-renee-montoya', 't-admin', [0, 1], [0, 3], 2, { task: 'Resourcing' }],
  ['r-renee-montoya', 't-pitch-deck', [0, 3], [1, 3], 3],
  ['r-renee-montoya', 't-admin', [0, 4], [0, 5], 2, { task: 'Quarterly planning' }],
  [
    'r-renee-montoya',
    't-workshop',
    [1, 2],
    [1, 3],
    3,
    { projectId: 'p-brand', task: 'Campaign review' },
  ],
  ['r-renee-montoya', 't-pitch-prep', [2, 1], [2, 3], 5, tentative],
  [
    'r-renee-montoya',
    't-workshop',
    [3, 2],
    [3, 3],
    4,
    { projectId: 'p-queen-app', task: 'Build kickoff' },
  ],
  ['r-renee-montoya', 't-admin', [4, 1], [4, 2], 2, { task: 'Resourcing review' }],
  ['r-helena-bertinelli', 't-delivery', [-1, 1], [1, 5], 5, { projectId: 'p-acme' }],
  ['r-helena-bertinelli', 't-delivery', [0, 1], [1, 4], 3, { projectId: 'p-brand' }],
  ['r-helena-bertinelli', 't-delivery', [2, 1], [2, 5], 5, { projectId: 'p-acme' }],
  ['r-helena-bertinelli', 't-delivery', [2, 1], [2, 3], 2, { projectId: 'p-brand' }],
  ['r-helena-bertinelli', 't-delivery', [4, 1], [6, 5], 5, { projectId: 'p-acme' }],
  ['r-helena-bertinelli', 't-delivery', [4, 1], [5, 5], 2, { projectId: 'p-brand' }],
  ['r-jefferson-pierce', 't-delivery', [-1, 1], [1, 4], 4, { projectId: 'p-planet-web' }],
  ['r-jefferson-pierce', 't-delivery', [0, 1], [1, 4], 3, { projectId: 'p-star-labs' }],
  ['r-jefferson-pierce', 't-pitch-prep', [2, 1], [2, 2], 3, tentative],
  ['r-jefferson-pierce', 't-delivery', [2, 1], [4, 4], 4, { projectId: 'p-planet-web' }],
  ['r-jefferson-pierce', 't-delivery', [2, 1], [3, 4], 2, { projectId: 'p-star-labs' }],
  ['r-jefferson-pierce', 't-admin', [3, 3], [3, 4], 2, { task: 'Resourcing plan' }],
  ['r-mia-dearden', 't-delivery', [0, 1], [2, 5], 4, { projectId: 'p-queen-app' }],
  ['r-mia-dearden', 't-pitch-prep', [0, 2], [0, 4], 2],
  ['r-mia-dearden', 't-training', [1, 4], [1, 5], 2, { note: 'Delivery management course' }],
  ['r-mia-dearden', 't-pitch-prep', [2, 2], [2, 4], 2, tentative],
  ['r-mia-dearden', 't-delivery', [3, 1], [4, 5], 4, { projectId: 'p-queen-app' }],
  ['r-mia-dearden', 't-admin', [3, 1], [3, 2], 2],
  // Client Services: Carter Hall holds the Queen Consolidated account (his weekly standup series is
  // added below); Kendra Saunders holds LexCorp and the Daily Planet
  ['r-carter-hall', 't-account', [0, 1], [1, 5], 3, { projectId: 'p-queen-retainer' }],
  ['r-carter-hall', 't-pitch-prep', [0, 3], [1, 1], 3],
  [
    'r-carter-hall',
    't-workshop',
    [1, 2],
    [1, 3],
    4,
    { projectId: 'p-queen-retainer', task: 'Client discovery sessions' },
  ],
  ['r-carter-hall', 't-pitch-prep', [2, 1], [2, 4], 4, tentative],
  ['r-carter-hall', 't-account', [2, 1], [3, 5], 3, { projectId: 'p-queen-retainer' }],
  [
    'r-carter-hall',
    't-workshop',
    [3, 3],
    [3, 4],
    4,
    { projectId: 'p-queen-app', task: 'Roadmap review' },
  ],
  ['r-kendra-saunders', 't-account', [0, 1], [1, 4], 4, { projectId: 'p-brand' }],
  ['r-kendra-saunders', 't-account', [0, 1], [0, 3], 3, { projectId: 'p-planet-web' }],
  [
    'r-kendra-saunders',
    't-workshop',
    [0, 4],
    [0, 4],
    3,
    { projectId: 'p-planet-web', task: 'Editorial stakeholder review' },
  ],
  ['r-kendra-saunders', 't-account', [1, 2], [1, 4], 3, { projectId: 'p-planet-web' }],
  ['r-kendra-saunders', 't-pitch-prep', [2, 1], [2, 3], 4, tentative],
  ['r-kendra-saunders', 't-account', [2, 1], [3, 4], 3, { projectId: 'p-brand' }],
  [
    'r-kendra-saunders',
    't-workshop',
    [4, 2],
    [4, 3],
    5,
    { projectId: 'p-brand', task: 'Campaign sign-off' },
  ],
  // Creatives
  ['r-tyler', 't-watch-design', [2, 1], [3, 3], 5, { task: 'Empty states' }],
  ['r-tyler', 't-design-system', [2, 1], [2, 3], 3],
  ['r-tyler', 't-pitch-concepts', [3, 1], [3, 4], 3, tentative],
  ['r-courtney-whitmore', 't-brand', [-1, 1], [0, 3], 5],
  ['r-courtney-whitmore', 't-design', [0, 1], [0, 5], 3, { projectId: 'p-planet-web' }],
  ['r-courtney-whitmore', 't-watch-design', [0, 4], [1, 3], 5],
  [
    'r-courtney-whitmore',
    't-design',
    [1, 1],
    [1, 4],
    4,
    { projectId: 'p-planet-web', note: 'Art direction for the newsroom pages' },
  ],
  ['r-courtney-whitmore', 't-brand-campaign', [2, 1], [4, 3], 5],
  ['r-courtney-whitmore', 't-pitch-concepts', [2, 1], [2, 4], 3, tentative],
  ['r-courtney-whitmore', 't-design-system', [3, 1], [3, 2], 2],
  ['r-beatriz-da-costa', 't-watch-design', [0, 1], [1, 3], 6, { task: 'Dashboard screens' }],
  ['r-beatriz-da-costa', 't-design-system', [0, 1], [0, 3], 2],
  ['r-beatriz-da-costa', 't-app-design', [1, 4], [2, 4], 6],
  ['r-beatriz-da-costa', 't-watch-design', [1, 4], [1, 5], 2, { task: 'Design QA' }],
  ['r-beatriz-da-costa', 't-brand-campaign', [2, 1], [2, 3], 2],
  ['r-beatriz-da-costa', 't-app-design', [3, 2], [3, 5], 5],
  ['r-beatriz-da-costa', 't-brand-campaign', [3, 2], [3, 4], 3],
  // Freelancers are booked onto one project, full time
  ['r-tora-olafsdotter', 't-planet-ux', [-1, 1], [1, 4], 8],
  ['r-tora-olafsdotter', 't-pitch-concepts', [2, 1], [3, 3], 8, tentative],
  ['r-jimmy-olsen', 't-design', [-1, 3], [0, 2], 8, { projectId: 'p-brand' }],
  ['r-jimmy-olsen', 't-brand-campaign', [1, 2], [3, 5], 8, { task: 'Launch film' }],
  ['r-harleen-quinzel', 't-brand', [-1, 1], [-1, 5], 8, { task: 'Campaign illustrations' }],
  ['r-kory-anders', 't-app-design', [-1, 2], [1, 5], 6],
  ['r-kory-anders', 't-design-system', [0, 2], [0, 4], 2],
  ['r-kory-anders', 't-design', [1, 4], [1, 5], 2, { projectId: 'p-planet-web' }],
  ['r-kory-anders', 't-watch-design', [2, 2], [3, 5], 5, { task: 'Launch page' }],
  ['r-kory-anders', 't-design-system', [2, 2], [2, 4], 2],
  ['r-kory-anders', 't-pitch-concepts', [3, 2], [3, 3], 3, tentative],
  ['r-rachel-roth', 't-brand', [0, 1], [1, 3], 5, { task: 'Brand voice guide' }],
  ['r-rachel-roth', 't-pitch-prep', [0, 3], [0, 5], 3],
  ['r-rachel-roth', 't-planet-cms', [1, 4], [1, 5], 4, { task: 'Template copy' }],
  ['r-rachel-roth', 't-brand-campaign', [2, 1], [3, 3], 5],
  ['r-rachel-roth', 't-planet-cms', [2, 2], [2, 4], 2],
  ['r-rachel-roth', 't-pitch-deck', [3, 1], [3, 2], 3, tentative],
  ['r-rachel-roth', 't-watch-comms', [3, 4], [4, 2], 4],
  // Front-End Dev
  ['r-nike', 't-code-review', [0, 1], [0, 5], 2, { projectId: 'p-planet-web' }],
  ['r-nike', 't-watch-build', [1, 1], [3, 3], 6],
  ['r-nike', 't-code-review', [1, 1], [1, 3], 2, { projectId: 'p-queen-app' }],
  ['r-nike', 't-planet-cms', [2, 1], [2, 4], 2, { task: 'Template handover' }],
  ['r-nike', 't-watch-qa', [3, 4], [4, 2], 4, { task: 'Fix regression findings' }],
  ['r-nike', 't-architecture', [3, 4], [3, 5], 3, { projectId: 'p-queen-app' }],
  ['r-alex', 't-app-build', [2, 1], [2, 3], 8],
  ['r-alex', 't-app-build', [3, 1], [3, 3], 8],
  ['r-ralph-dibny', 't-wires', [-1, 1], [-1, 3], 4, { task: 'Technical spikes' }],
  ['r-ralph-dibny', 't-watch-build', [0, 1], [2, 4], 5],
  ['r-ralph-dibny', 't-code-review', [0, 1], [0, 5], 2],
  [
    'r-ralph-dibny',
    't-architecture',
    [1, 1],
    [1, 3],
    4,
    { projectId: 'p-queen-app', task: 'App build plan' },
  ],
  ['r-ralph-dibny', 't-code-review', [1, 4], [2, 4], 2],
  ['r-ralph-dibny', 't-app-build', [3, 1], [4, 4], 5],
  ['r-ralph-dibny', 't-code-review', [3, 1], [3, 3], 3],
  ['r-jessica-cruz', 't-watch-build', [0, 1], [2, 4], 6, { task: 'Navigation and search' }],
  ['r-jessica-cruz', 't-planet-cms', [0, 4], [1, 2], 2, { task: 'Search handover' }],
  ['r-jessica-cruz', 't-code-review', [1, 3], [1, 5], 2, { projectId: 'p-planet-web' }],
  ['r-jessica-cruz', 't-watch-qa', [3, 1], [3, 4], 5, { task: 'Fix regression findings' }],
  ['r-jessica-cruz', 't-app-build', [3, 1], [3, 3], 3],
  ['r-kyle-rayner', 't-app-build', [2, 1], [4, 3], 8],
  ['r-kyle-rayner', 't-app-build', [5, 2], [5, 4], 6, tentative],
  ['r-jesse-quick', 't-star-platform', [-1, 1], [0, 5], 5, { task: 'Operator console' }],
  ['r-jesse-quick', 't-planet-ux', [0, 1], [0, 3], 2],
  ['r-jesse-quick', 't-training', [0, 4], [0, 5], 3],
  ['r-jesse-quick', 't-star-platform', [1, 1], [1, 4], 5],
  ['r-jesse-quick', 't-planet-cms', [2, 1], [3, 3], 6],
  ['r-jesse-quick', 't-star-platform', [2, 1], [2, 2], 2, { task: 'Console handover' }],
  ['r-garfield-logan', 't-planet-ux', [-1, 3], [0, 4], 6, { task: 'Prototype build' }],
  ['r-garfield-logan', 't-design-system', [0, 1], [0, 3], 2],
  ['r-garfield-logan', 't-planet-cms', [2, 1], [3, 4], 6],
  ['r-garfield-logan', 't-code-review', [2, 3], [2, 5], 2],
  ['r-garfield-logan', 't-planet-qa', [3, 2], [3, 4], 2],
  [
    'r-cassandra-cain',
    't-code-review',
    [0, 1],
    [0, 5],
    4,
    { projectId: 'p-acme', task: 'Accessibility audit' },
  ],
  ['r-cassandra-cain', 't-planet-qa', [0, 3], [1, 3], 4],
  [
    'r-cassandra-cain',
    't-code-review',
    [1, 1],
    [1, 3],
    3,
    { projectId: 'p-queen-app', task: 'Accessibility review' },
  ],
  ['r-cassandra-cain', 't-planet-cms', [2, 2], [3, 4], 5],
  ['r-cassandra-cain', 't-watch-qa', [3, 1], [3, 3], 3],
  ['r-stephanie-brown', 't-training', [1, 1], [1, 2], 8, { note: 'First week: studio setup' }],
  ['r-stephanie-brown', 't-watch-build', [1, 3], [2, 4], 5, { task: 'Pairing on navigation' }],
  ['r-stephanie-brown', 't-training', [1, 3], [1, 5], 2],
  ['r-stephanie-brown', 't-design-system', [2, 1], [3, 4], 3],
  ['r-stephanie-brown', 't-watch-qa', [3, 1], [3, 4], 4],
  // Back-end Engineer
  ['r-alan-scott', 't-star-platform', [-1, 1], [1, 4], 5],
  ['r-alan-scott', 't-code-review', [0, 1], [0, 4], 2],
  ['r-alan-scott', 't-watch-api', [1, 2], [1, 3], 4, { task: 'Auth service review' }],
  ['r-alan-scott', 't-architecture', [1, 4], [2, 2], 3, { projectId: 'p-queen-app' }],
  ['r-alan-scott', 't-star-platform', [2, 3], [3, 4], 5],
  ['r-alan-scott', 't-code-review', [3, 1], [3, 3], 2],
  ['r-jonn-jonzz', 't-planet-cms', [0, 1], [1, 4], 5, { task: 'CMS integration' }],
  ['r-jonn-jonzz', 't-architecture', [0, 1], [0, 2], 3, { projectId: 'p-star-labs' }],
  ['r-jonn-jonzz', 't-architecture', [0, 3], [0, 5], 3, { projectId: 'p-queen-app' }],
  [
    'r-jonn-jonzz',
    't-architecture',
    [1, 1],
    [1, 3],
    3,
    { projectId: 'p-queen-app', task: 'App API design' },
  ],
  ['r-jonn-jonzz', 't-architecture', [1, 5], [1, 5], 4, { task: 'Tech radar' }],
  ['r-jonn-jonzz', 't-app-build', [2, 1], [3, 5], 5],
  ['r-jonn-jonzz', 't-pitch-prep', [2, 2], [2, 4], 3, tentative],
  ['r-ray-palmer', 't-watch-api', [0, 1], [2, 4], 6],
  ['r-ray-palmer', 't-code-review', [0, 1], [0, 3], 2],
  [
    'r-ray-palmer',
    't-architecture',
    [1, 4],
    [1, 5],
    2,
    { projectId: 'p-queen-app', task: 'API contract' },
  ],
  ['r-ray-palmer', 't-app-build', [2, 1], [2, 3], 2, { task: 'API contract' }],
  ['r-ray-palmer', 't-app-build', [3, 1], [4, 3], 4],
  ['r-ray-palmer', 't-watch-api', [3, 2], [3, 4], 4, { task: 'Rate limiting' }],
  ['r-michael-holt', 't-star-platform', [-1, 1], [0, 2], 5],
  ['r-michael-holt', 't-retainer', [0, 3], [1, 2], 6, { task: 'Payments patch' }],
  ['r-michael-holt', 't-star-platform', [0, 3], [0, 5], 2, { task: 'Handover' }],
  ['r-michael-holt', 't-app-build', [1, 3], [3, 3], 6, { task: 'App API' }],
  ['r-michael-holt', 't-retainer', [2, 1], [2, 2], 2],
  ['r-ted-grant', 't-watch-api', [0, 1], [0, 4], 4, { task: 'Webhook fixes' }],
  ['r-ted-grant', 't-code-review', [0, 1], [0, 3], 3],
  ['r-ted-grant', 't-planet-cms', [1, 1], [2, 4], 6],
  ['r-ted-grant', 't-watch-api', [1, 1], [1, 2], 2, { task: 'Webhook handover' }],
  ['r-ted-grant', 't-planet-cms', [3, 1], [3, 4], 5],
  ['r-ted-grant', 't-retainer', [4, 3], [4, 4], 4],
  ['r-jay-garrick', 't-retainer', [-1, 1], [-1, 4], 4],
  ['r-jay-garrick', 't-retainer', [0, 1], [0, 4], 4],
  ['r-jay-garrick', 't-code-review', [0, 1], [0, 4], 2],
  ['r-jay-garrick', 't-planet-cms', [1, 1], [2, 3], 5],
  ['r-jay-garrick', 't-retainer', [1, 1], [1, 3], 2],
  ['r-jay-garrick', 't-watch-api', [3, 1], [3, 4], 5],
  ['r-ryan-choi', 't-star-data', [-1, 1], [1, 5], 8],
  ['r-ryan-choi', 't-star-data', [2, 1], [2, 4], 8],
  [
    'r-ryan-choi',
    't-star-data',
    [3, 1],
    [3, 3],
    8,
    { ...tentative, note: 'Extension awaiting sign-off' },
  ],
  ['r-john-stewart', 't-star-platform', [0, 1], [1, 2], 6],
  ['r-john-stewart', 't-admin', [0, 4], [0, 5], 2, { task: 'Hosting review' }],
  ['r-john-stewart', 't-watch-launch', [1, 3], [1, 5], 4, { task: 'Release pipeline' }],
  [
    'r-john-stewart',
    't-architecture',
    [1, 3],
    [1, 4],
    2,
    { projectId: 'p-planet-web', task: 'Hosting plan' },
  ],
  ['r-john-stewart', 't-star-platform', [2, 1], [2, 4], 5],
  ['r-john-stewart', 't-watch-launch', [2, 2], [2, 4], 2],
  ['r-john-stewart', 't-watch-launch', [6, 1], [6, 5], 8, { note: 'Release night on call' }],
  ['r-billy-batson', 't-watch-api', [-1, 1], [0, 3], 5],
  ['r-billy-batson', 't-training', [0, 1], [0, 5], 2],
  ['r-billy-batson', 't-app-build', [2, 1], [3, 4], 5],
  ['r-billy-batson', 't-training', [2, 3], [2, 4], 2],
  // QA
  ['r-linda-park', 't-star-qa', [0, 1], [0, 4], 4],
  ['r-linda-park', 't-qa-review', [0, 1], [0, 3], 3, { projectId: 'p-planet-web' }],
  ['r-linda-park', 't-qa-review', [0, 5], [0, 5], 3, { task: 'Test plan templates' }],
  ['r-linda-park', 't-watch-qa', [1, 1], [2, 3], 5],
  ['r-linda-park', 't-qa-review', [1, 3], [1, 5], 3, { projectId: 'p-queen-app' }],
  ['r-linda-park', 't-planet-qa', [2, 1], [2, 4], 3],
  ['r-linda-park', 't-watch-qa', [3, 1], [4, 4], 6],
  ['r-linda-park', 't-star-qa', [3, 2], [3, 3], 2],
  ['r-vic-sage', 't-star-qa', [0, 1], [1, 2], 5],
  ['r-vic-sage', 't-watch-qa', [0, 3], [0, 5], 3],
  ['r-vic-sage', 't-planet-qa', [1, 3], [2, 2], 5],
  ['r-vic-sage', 't-qa-review', [1, 3], [1, 5], 2, { projectId: 'p-star-labs' }],
  ['r-vic-sage', 't-star-qa', [2, 3], [2, 5], 6],
  ['r-vic-sage', 't-watch-qa', [3, 1], [3, 5], 6],
  ['r-vic-sage', 't-app-qa', [6, 1], [6, 4], 8],
  ['r-cissie-king-jones', 't-watch-qa', [0, 1], [1, 3], 5, { task: 'Regression suite' }],
  ['r-cissie-king-jones', 't-qa-review', [0, 1], [0, 2], 3, { task: 'Test plan' }],
  ['r-cissie-king-jones', 't-app-qa', [1, 2], [1, 4], 3, { task: 'Device lab setup' }],
  ['r-cissie-king-jones', 't-watch-qa', [2, 1], [3, 3], 6],
  ['r-cissie-king-jones', 't-star-qa', [2, 4], [2, 5], 2],
  ['r-cissie-king-jones', 't-star-qa', [3, 4], [3, 5], 5],
  // Marketing
  ['r-pam', 't-pitch-prep', [0, 3], [0, 5], 2],
  ['r-pam', 't-pitch-prep', [1, 3], [1, 4], 4],
  ['r-pam', 't-watch-comms', [1, 3], [1, 5], 3],
  ['r-pam', 't-brand-campaign', [2, 1], [3, 3], 5, { task: 'Press kit' }],
  ['r-pam', 't-studio-marketing', [2, 1], [2, 2], 2],
  ['r-pam', 't-watch-comms', [2, 4], [2, 5], 3],
  ['r-mari-mccabe', 't-brand-campaign', [0, 1], [0, 4], 4, { task: 'Media plan' }],
  ['r-mari-mccabe', 't-studio-marketing', [0, 1], [0, 2], 3, { task: 'Newsletter' }],
  ['r-mari-mccabe', 't-watch-comms', [1, 1], [1, 5], 3],
  ['r-mari-mccabe', 't-pitch-prep', [1, 1], [1, 3], 3],
  ['r-mari-mccabe', 't-brand-campaign', [2, 1], [3, 4], 4],
  ['r-mari-mccabe', 't-pitch-deck', [2, 1], [2, 2], 4, tentative],
  ['r-mari-mccabe', 't-watch-comms', [3, 1], [3, 2], 3],
  ['r-mari-mccabe', 't-studio-marketing', [4, 2], [4, 3], 3],
  // Placeholders
  ['r-ph-senior-fe', 't-app-build', [3, 1], [4, 5], 8, tentative],
  ['r-ph-creative', 't-pitch-concepts', [2, 1], [3, 5], 8, tentative],
  // Partner studios carry spans only, no hours.
  ['r-ext-justice-society', 't-brand-campaign', [3, 1], [3, 5], 0, { task: 'Launch film shoot' }],
  ['r-ext-justice-society', 't-watch-launch', [6, 1], [6, 5], 0, tentative],
  ['r-ext-doom-patrol', 't-watch-qa', [4, 1], [5, 3], 0, { task: 'Cross-browser testing' }],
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

/** Clark Kent's fixture week at six hours a day, leaving room for the review work beside it. */
export function matchDemoHours(allocation: Allocation): Allocation {
  return allocation.id === 'a-nike-1' ? { ...allocation, hoursPerDay: 6 } : allocation
}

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
