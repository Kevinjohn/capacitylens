import { test } from '@japa/runner'
import { addDaysISO, calculateDayIndex, getWeekday } from '@capacitylens/shared/lib/dateMath'
import {
  buildCapacityWindow,
  resolveUtilisationFromCapacity,
} from '@capacitylens/shared/lib/capacity'
import {
  isStartOnNonEffectiveWeekday,
  resolveEffectiveWorkingWeek,
} from '@capacitylens/shared/lib/workingWeek'
import { isPresetColor, NEUTRAL_COLOR } from '@capacitylens/shared/lib/color'
import {
  ALLOCATION_STATUSES,
  EMPLOYMENT_TYPES,
  TIME_OFF_TYPES,
  type AppData,
} from '@capacitylens/shared/types/entities'
import { INTERNAL_CLIENT_NAME } from '@capacitylens/shared/data/internalClient'
import { demoSeed, seed, seedForCurrentWeek, seedForDemo } from '#database/seed_data/seed'
import {
  findEasterSunday,
  findIndependenceDay,
  findThanksgiving,
} from '#database/seed_data/annual_closures'
import {
  buildCompanyExport,
  parseCompanyExport,
  serializeCompanyExport,
} from '#services/export/company_export'
import { SEED_WEEK, STUDIO, only, studio } from '#tests/helpers/unit/seed_helpers'

test.group('fixed demo seed', () => {
  test('returns fresh tables, rows and nested working-day arrays on every call', ({ assert }) => {
    const first = seed()
    const second = seed()
    const expected = structuredClone(second)

    assert.deepEqual(first, second)
    for (const company of first.companies) company.workingDays?.push(0)
    for (const resource of first.resources) {
      resource.workingDays.push(0)
      resource.halfDays.push(1)
    }
    for (const key of Object.keys(first) as (keyof typeof first)[]) {
      assert.notStrictEqual(first[key], second[key])
      for (const row of first[key]) row.updatedAt = '2031-09-17T00:00:00.000Z'
      first[key].length = 0
    }

    assert.deepEqual(second, expected)
    assert.deepEqual(seed(), expected)
  })

  test('keeps the small test fixture the server and browser specs rely on', ({ assert }) => {
    const fixture = studio(seed())
    assert.deepEqual(
      fixture.resources.map((row) => row.id),
      ['r-tyler', 'r-pam', 'r-nike', 'r-alex', 'r-ph-designer', 'r-ext-northstar']
    )
    assert.deepEqual(
      fixture.disciplines.map((row) => row.name),
      ['Design', 'Development', 'Copywriting']
    )
    assert.deepEqual(
      fixture.allocations.map((row) => row.id),
      [
        'a-tyler-1',
        'a-tyler-2',
        'a-nike-1',
        'a-alex-1',
        'a-ph-1',
        'a-ext-1',
        'a-pam-1',
        'a-alex-design',
      ]
    )
    assert.deepEqual(
      fixture.timeOff.map((row) => row.id),
      ['to-tyler']
    )
    assert.deepEqual(fixture.closures, [])
    assert.containsSubset(fixture.companies[0], {
      placeholdersEnabled: null,
      externalEnabled: null,
    })
  })

  test('gives every company exactly one builtin Internal client', ({ assert }) => {
    const data = seed()
    for (const company of data.companies) {
      const internal = data.clients.filter((c) => c.builtin === true && c.companyId === company.id)
      assert.lengthOf(internal, 1)
      assert.equal(internal[0]?.name, INTERNAL_CLIENT_NAME)
    }
  })
})

test.group('demo studio', () => {
  const demo = studio(demoSeed())
  const active = demo.resources.filter((row) => row.archivedAt === null)
  const people = active.filter((row) => row.kind === 'person')
  const byId = new Map(demo.resources.map((row) => [row.id, row]))

  test('returns fresh copies on every call', ({ assert }) => {
    const first = demoSeed()
    const expected = structuredClone(demoSeed())
    for (const resource of first.resources) resource.workingDays.push(0)
    for (const key of Object.keys(first) as (keyof AppData)[]) first[key].length = 0
    assert.deepEqual(demoSeed(), expected)
    const current = seedForCurrentWeek('2031-09-17')
    for (const key of Object.keys(current) as (keyof AppData)[]) current[key].length = 0
    assert.isAbove(seedForCurrentWeek('2031-09-17').resources.length, 40)
  })

  test('has 37 active people in seven disciplines, coloured by discipline', ({ assert }) => {
    const headcount = demo.disciplines.map((discipline) => [
      discipline.name,
      people.filter((person) => person.disciplineId === discipline.id).length,
    ])
    assert.deepEqual(headcount, [
      ['Project Management', 4],
      ['Client Services', 2],
      ['Creatives', 8],
      ['Front-End Dev', 9],
      ['Back-end Engineer', 9],
      ['QA', 3],
      ['Marketing', 2],
    ])
    for (const resource of demo.resources) {
      if (resource.kind === 'external') {
        assert.equal(resource.color, NEUTRAL_COLOR)
        continue
      }
      const discipline = only(demo.disciplines, (row) => row.id === resource.disciplineId)
      assert.equal(resource.color, discipline.color)
    }
    for (const discipline of demo.disciplines) assert.isTrue(isPresetColor(discipline.color))
  })

  test('keeps the people demo:capture links to as active studio people', ({ assert }) => {
    for (const id of ['r-tyler', 'r-nike', 'r-pam', 'r-alex', 'r-john-stewart']) {
      assert.containsSubset(byId.get(id), { kind: 'person', archivedAt: null })
    }
  })

  test('mixes contracts, engagements, working patterns, availability and favourites', ({
    assert,
  }) => {
    const count = (predicate: (row: (typeof people)[number]) => boolean) =>
      people.filter(predicate).length
    for (const type of EMPLOYMENT_TYPES) {
      assert.isAbove(
        count((row) => row.employmentType === type),
        0
      )
    }
    assert.isAtLeast(
      count((row) => row.engagement === 'supplementary'),
      2
    )
    assert.isAtLeast(
      count((row) => row.workingDays.join() === '1,2,3,4'),
      2
    )
    assert.isAtLeast(
      count((row) => row.halfDays.join() === '5'),
      1
    )
    assert.isAtLeast(
      count((row) => row.workingHoursPerDay === 6),
      1
    )
    assert.isAtLeast(
      count((row) => row.isFavourite === true),
      3
    )
    assert.isAtMost(
      count((row) => row.isFavourite === true),
      4
    )
    const starts = people.flatMap((row) => row.firstAvailableDate ?? [])
    const ends = people.flatMap((row) => row.lastAvailableDate ?? [])
    assert.isTrue(starts.some((date) => date >= '2026-06-08' && date <= '2026-06-19'))
    assert.include(ends, '2026-05-29')
    assert.isTrue(ends.some((date) => date >= '2026-06-29' && date <= '2026-07-17'))
  })

  test('has project-bound placeholders, two partner studios and archived former freelancers', ({
    assert,
  }) => {
    const placeholders = active.filter((row) => row.kind === 'placeholder')
    assert.isAtLeast(placeholders.length, 2)
    assert.isAtMost(placeholders.length, 3)
    for (const row of placeholders) assert.isNotNull(row.projectId)
    const externals = active.filter((row) => row.kind === 'external').map((row) => row.name)
    assert.includeMembers(externals, ['Justice Society', 'Doom Patrol'])
    const archived = demo.resources.filter((row) => row.archivedAt !== null)
    assert.isAtLeast(archived.length, 1)
    assert.isAtMost(archived.length, 2)
    for (const row of archived) assert.notEqual(row.employmentType, 'permanent')
    assert.containsSubset(demo.companies[0], { placeholdersEnabled: true, externalEnabled: true })
  })

  test('has four active clients and seven active projects, one client owning three', ({
    assert,
  }) => {
    const clients = demo.clients.filter((row) => !row.builtin && row.archivedAt === null)
    const projects = demo.projects.filter((row) => row.archivedAt === null)
    assert.lengthOf(clients, 4)
    assert.lengthOf(projects, 7)
    assert.deepEqual(
      clients.map((client) => projects.filter((row) => row.clientId === client.id).length).sort(),
      [1, 1, 2, 3]
    )
    assert.lengthOf(
      demo.projects.filter((row) => row.archivedAt !== null),
      1
    )
    const coded = demo.projects.filter((row) => row.isPrivate === true)
    assert.lengthOf(coded, 1)
    assert.isOk(coded[0]?.codeName)
    assert.deepEqual(
      demo.clients.filter((row) => row.isPrivate === true || row.codeName !== null),
      []
    )
    const watchtower = demo.phases.filter((row) => row.projectId === 'p-acme')
    assert.deepEqual(
      watchtower.map((row) => row.name).sort(),
      ['Build', 'Design', 'Discovery', 'Launch', 'QA'].sort()
    )
    assert.equal(
      only(demo.projects, (row) => row.id === 'p-acme').clientId,
      only(clients, (row) => projects.filter((p) => p.clientId === row.id).length === 3).id
    )
  })

  test('gives every studio project its client colour, one colour per client', ({ assert }) => {
    const clients = demo.clients.filter((row) => !row.builtin)
    assert.equal(new Set(clients.map((row) => row.color)).size, clients.length)
    for (const client of clients) assert.isTrue(isPresetColor(client.color))
    for (const project of demo.projects) {
      assert.equal(project.color, only(clients, (row) => row.id === project.clientId).color)
    }
  })

  test('books work in stints of three weeks at most, across several clients per discipline', ({
    assert,
  }) => {
    for (const row of demo.allocations) {
      assert.isBelow(calculateDayIndex(row.endDate, row.startDate), 21, row.id)
    }
    const projects = new Map(demo.projects.map((row) => [row.id, row]))
    const activities = new Map(demo.activities.map((row) => [row.id, row]))
    for (const discipline of demo.disciplines) {
      const members = new Set(
        people.filter((row) => row.disciplineId === discipline.id).map((row) => row.id)
      )
      const clientIds = demo.allocations
        .filter((row) => members.has(row.resourceId))
        .flatMap((row) => {
          const projectId = row.projectId ?? activities.get(row.activityId)?.projectId
          return projectId ? (projects.get(projectId)?.clientId ?? []) : []
        })
      assert.isAtLeast(new Set(clientIds).size, 3, discipline.name)
    }
  })

  test('splits every booked permanent person across more than one thread this week and next', ({
    assert,
  }) => {
    const permanent = people.filter((row) => row.employmentType === 'permanent')
    assert.isAbove(permanent.length, 20)
    for (const person of permanent) {
      const threads = demo.allocations
        .filter(
          (row) =>
            row.resourceId === person.id &&
            row.endDate >= '2026-06-01' &&
            row.startDate <= '2026-06-12'
        )
        .map((row) => `${row.activityId} ${row.projectId ?? ''}`)
      if (threads.length > 0) assert.isAtLeast(new Set(threads).size, 2, person.id)
    }
  })

  test('gives each project in delivery one project manager', ({ assert }) => {
    const managers = new Map<string, Set<string>>()
    for (const row of demo.allocations) {
      if (row.activityId !== 't-delivery' || row.projectId === null) continue
      managers.set(row.projectId, (managers.get(row.projectId) ?? new Set()).add(row.resourceId))
    }
    assert.deepEqual(
      [...managers.keys()].sort(),
      ['p-acme', 'p-brand', 'p-planet-web', 'p-queen-app', 'p-star-labs'].sort()
    )
    for (const [projectId, owners] of managers) assert.equal(owners.size, 1, projectId)
  })

  test('books partner studios, every status and activity kind, a series, tasks and notes', ({
    assert,
  }) => {
    const activities = new Map(demo.activities.map((row) => [row.id, row]))
    for (const name of ['Justice Society', 'Doom Patrol']) {
      const partner = only(demo.resources, (row) => row.name === name)
      const bookings = demo.allocations.filter((row) => row.resourceId === partner.id)
      assert.isAbove(bookings.length, 0)
      for (const row of bookings) assert.equal(row.hoursPerDay, 0)
    }
    for (const status of ALLOCATION_STATUSES) {
      assert.isTrue(demo.allocations.some((row) => row.status === status))
    }
    for (const row of demo.allocations) {
      if (row.status === 'completed') assert.isTrue(row.endDate < SEED_WEEK)
    }
    assert.isTrue(
      demo.allocations.some(
        (row) =>
          row.status === 'tentative' &&
          row.startDate >= '2026-06-15' &&
          row.startDate < '2026-07-06'
      )
    )
    const kinds = demo.allocations.map((row) => activities.get(row.activityId)?.kind)
    assert.deepEqual(new Set(kinds), new Set(['project', 'internal', 'allProjects']))
    const allProjects = demo.allocations.filter(
      (row) => activities.get(row.activityId)?.kind === 'allProjects'
    )
    assert.isTrue(allProjects.some((row) => row.projectId !== null))
    assert.isTrue(allProjects.some((row) => row.projectId === null))
    const series = demo.allocations.filter((row) => row.seriesId !== null)
    assert.equal(new Set(series.map((row) => row.seriesId)).size, 1)
    assert.isAtLeast(series.length, 8)
    for (const [index, row] of series.entries()) {
      assert.equal(row.startDate, addDaysISO('2026-05-25', 7 * index))
    }
    assert.isTrue(demo.allocations.some((row) => row.task !== null))
    assert.isTrue(demo.allocations.some((row) => row.note !== null))
    assert.isTrue(demo.allocations.some((row) => row.startDate < SEED_WEEK))
    assert.isTrue(demo.allocations.some((row) => row.endDate >= '2026-07-13'))
  })

  test('shows over-allocated, half-booked and benched people next week', ({ assert }) => {
    const company = only(demo.companies, () => true)
    const utilisation = people.map((resource) => {
      const days = buildCapacityWindow({
        resource,
        allocations: demo.allocations.filter((row) => row.resourceId === resource.id),
        timeOff: demo.timeOff,
        start: '2026-06-08',
        end: '2026-06-12',
        effectiveWeek: resolveEffectiveWorkingWeek(resource, company.workingDays ?? []),
        closures: demo.closures,
      })
      const booked = days.some((day) => day.allocated > 0)
      return {
        over: days.some((day) => day.over),
        ratio: resolveUtilisationFromCapacity(days),
        booked,
      }
    })
    const available = people.filter((row) => (row.firstAvailableDate ?? '') <= '2026-06-08')
    assert.isAtLeast(utilisation.filter((row) => row.over).length, 3)
    assert.isAtLeast(
      utilisation.filter((row) => !row.over && row.ratio >= 0.5 && row.ratio <= 0.75).length,
      2
    )
    const bench = people.filter(
      (row, index) =>
        !utilisation[index]?.booked &&
        available.includes(row) &&
        (row.lastAvailableDate ?? '9999-12-31') >= '2026-06-12'
    )
    assert.isAtLeast(bench.length, 2)
  })

  test('covers every time-off type for people', ({ assert }) => {
    assert.isAtLeast(demo.timeOff.length, 6)
    assert.isAtMost(demo.timeOff.length, 8)
    assert.deepEqual(new Set(demo.timeOff.map((row) => row.type)), new Set(TIME_OFF_TYPES))
    for (const row of demo.timeOff) assert.equal(byId.get(row.resourceId)?.kind, 'person')
  })

  test('books people only inside their availability and from a working day', ({ assert }) => {
    for (const row of demo.allocations) {
      const resource = byId.get(row.resourceId)
      assert.isNull(resource?.archivedAt)
      if (resource?.kind !== 'person') continue
      if (resource.firstAvailableDate) {
        assert.isTrue(row.startDate >= resource.firstAvailableDate)
      }
      if (resource.lastAvailableDate) assert.isTrue(row.endDate <= resource.lastAvailableDate)
      const weekday = new Date(`${row.startDate}T00:00:00Z`).getUTCDay()
      assert.include(resource.workingDays, weekday)
    }
  })

  test('passes the company import validation with unique ids', ({ assert }) => {
    for (const data of [demoSeed(), seedForCurrentWeek('2026-12-10')]) {
      const document = buildCompanyExport(data, { companyId: STUDIO, completeness: 'full' })
      assert.doesNotThrow(() => parseCompanyExport(serializeCompanyExport(document)))
      for (const key of Object.keys(data) as (keyof AppData)[]) {
        const ids = data[key].map((row) => row.id)
        assert.equal(new Set(ids).size, ids.length, key)
      }
    }
  })
})

test.group('runtime demo seed', () => {
  test('starts the disposable demo on the next workweek only when the reference date is a weekend', ({
    assert,
  }) => {
    const firstAllocationStart = (referenceDate: string) =>
      seedForDemo(referenceDate).allocations[0]?.startDate

    assert.equal(firstAllocationStart('2027-01-02'), '2027-01-04')
    assert.equal(firstAllocationStart('2027-01-03'), '2027-01-04')
    for (const weekday of ['2027-01-01', '2027-01-04']) {
      assert.deepEqual(seedForDemo(weekday), seedForCurrentWeek(weekday))
    }
    assert.deepEqual(seedForCurrentWeek('2027-01-02'), seedForCurrentWeek('2027-01-03'))
  })

  test('shifts dated scenarios onto the reference week while retaining their relative layout', ({
    assert,
  }) => {
    const fixed = demoSeed()
    const current = seedForCurrentWeek('2031-09-17')
    const offset = calculateDayIndex('2031-09-15', SEED_WEEK)

    assert.containsSubset(current.allocations[0], {
      startDate: '2031-09-15',
      endDate: '2031-09-18',
    })
    for (const key of ['allocations', 'timeOff'] as const) {
      assert.deepEqual(
        current[key].map((row) => row.id),
        fixed[key].map((row) => row.id)
      )
      const original = new Map(fixed[key].map((row) => [row.id, row]))
      assert.deepEqual(
        current[key].map((row) => [
          calculateDayIndex(row.startDate, original.get(row.id)?.startDate ?? ''),
          calculateDayIndex(row.endDate, original.get(row.id)?.endDate ?? ''),
        ]),
        fixed[key].map(() => [offset, offset])
      )
    }
    assert.containsSubset(current.timeOff[0], {
      startDate: '2031-09-24',
      endDate: '2031-09-26',
    })
    const shifted = (date: string | null) => (date === null ? null : addDaysISO(date, offset))
    assert.deepEqual(
      current.resources.map((row) => [row.id, row.firstAvailableDate, row.lastAvailableDate]),
      fixed.resources.map((row) => [
        row.id,
        shifted(row.firstAvailableDate),
        shifted(row.lastAvailableDate),
      ])
    )
    assert.isTrue(current.resources.some((row) => row.lastAvailableDate !== null))
    assert.deepEqual(current.companies, fixed.companies)
  })

  test('anchors annual closures to their real calendar dates for the reference week', ({
    assert,
  }) => {
    const closures = (referenceDate: string) =>
      Object.fromEntries(
        seedForCurrentWeek(referenceDate).closures.map((row) => [
          row.name,
          [row.startDate, row.endDate],
        ])
      )
    assert.deepEqual(closures('2026-12-10'), {
      'Easter': ['2027-03-26', '2027-03-29'],
      'Independence Day': ['2027-07-05', '2027-07-05'],
      'Thanksgiving & Black Friday': ['2027-11-25', '2027-11-26'],
      'Christmas & New Year shutdown': ['2026-12-24', '2027-01-01'],
    })
    assert.deepEqual(closures('2027-01-01')['Christmas & New Year shutdown'], [
      '2026-12-24',
      '2027-01-01',
    ])
    assert.deepEqual(closures('2029-01-01')['Christmas & New Year shutdown'], [
      '2028-12-24',
      '2029-01-01',
    ])
    assert.deepEqual(closures('2028-02-02'), {
      'Easter': ['2028-04-14', '2028-04-17'],
      'Independence Day': ['2028-07-04', '2028-07-04'],
      'Thanksgiving & Black Friday': ['2028-11-23', '2028-11-24'],
      'Christmas & New Year shutdown': ['2028-12-24', '2029-01-01'],
    })
    assert.deepEqual(
      demoSeed().closures.map((row) => row.startDate),
      ['2027-03-26', '2026-07-03', '2026-11-26', '2026-12-24']
    )
  })

  for (const [label, reference, closureId] of [
    ['Christmas and New Year', '2026-12-13', 'cl-winter-shutdown'],
    ['Easter', '2027-03-23', 'cl-easter'],
    ['observed Independence Day', '2026-06-30', 'cl-independence-day'],
    ['Thanksgiving', '2026-11-25', 'cl-thanksgiving'],
  ] as const) {
    test(`leaves ${label} unbooked and keeps valid allocation starts`, ({ assert }) => {
      const data = studio(seedForCurrentWeek(reference))
      const company = only(data.companies, () => true)
      const holiday = only(data.closures, (row) => row.id === closureId)
      const resources = new Map(data.resources.map((row) => [row.id, row]))
      assert.isTrue(data.allocations.some((row) => row.endDate < holiday.startDate))
      assert.isTrue(data.allocations.some((row) => row.startDate > holiday.endDate))
      assert.deepEqual(data.allocations, studio(seedForCurrentWeek(reference)).allocations)
      assert.equal(new Set(data.allocations.map((row) => row.id)).size, data.allocations.length)
      for (const row of data.allocations) {
        assert.isFalse(
          data.closures.some(
            (closure) => row.startDate <= closure.endDate && row.endDate >= closure.startDate
          ),
          row.id
        )
        const resource = resources.get(row.resourceId)
        if (!resource) throw new Error(`Missing demo resource for ${row.id}`)
        const week = resolveEffectiveWorkingWeek(resource, company.workingDays ?? [])
        assert.isFalse(
          isStartOnNonEffectiveWeekday(
            week,
            row.ignoreWorkingDays ?? false,
            getWeekday(row.startDate)
          ),
          row.id
        )
        if (resource.firstAvailableDate) {
          assert.isTrue(row.startDate >= resource.firstAvailableDate)
        }
        if (resource.lastAvailableDate) assert.isTrue(row.endDate <= resource.lastAvailableDate)
      }
      const document = buildCompanyExport(data, { companyId: STUDIO, completeness: 'full' })
      assert.doesNotThrow(() => parseCompanyExport(serializeCompanyExport(document)))
    })
  }

  test('resumes bookings after the shutdown and keeps real overload and time-off conflicts', ({
    assert,
  }) => {
    const data = studio(seedForCurrentWeek('2026-12-13'))
    const company = only(data.companies, () => true)
    const booking = only(demoSeed().allocations, (row) => row.id === 'a-demo-kyle-rayner-1')
    assert.deepEqual(
      data.allocations.filter((row) => row.id.startsWith(booking.id)),
      [
        { ...booking, startDate: '2026-12-21', endDate: '2026-12-23' },
        {
          ...booking,
          id: 'a-demo-kyle-rayner-1-after-2027-01-04',
          startDate: '2027-01-04',
          endDate: '2027-01-06',
        },
      ]
    )
    const standups = data.allocations.filter((row) => row.seriesId === 'series-queen-standup')
    assert.include(
      standups.map((row) => row.startDate),
      '2026-12-21'
    )
    assert.notInclude(
      standups.map((row) => row.startDate),
      '2026-12-28'
    )
    assert.include(
      standups.map((row) => row.startDate),
      '2027-01-04'
    )
    const capacity = (resourceId: string, start: string, end: string) => {
      const resource = only(data.resources, (row) => row.id === resourceId)
      return buildCapacityWindow({
        resource,
        allocations: data.allocations.filter((row) => row.resourceId === resourceId),
        timeOff: data.timeOff,
        effectiveWeek: resolveEffectiveWorkingWeek(resource, company.workingDays ?? []),
        start,
        end,
        closures: data.closures,
      })
    }
    for (const id of ['r-courtney-whitmore', 'r-ralph-dibny', 'r-alan-scott']) {
      assert.isTrue(
        capacity(id, '2026-12-14', '2026-12-18').some((day) => day.over),
        id
      )
    }
    assert.isTrue(
      data.timeOff.some(
        (row) =>
          row.resourceId === 'r-jessica-cruz' &&
          row.type === 'sick' &&
          row.startDate === '2026-12-08' &&
          row.endDate === '2026-12-09'
      )
    )
    assert.containsSubset(capacity('r-jessica-cruz', '2026-12-08', '2026-12-08')[0], {
      available: 0,
      allocated: 6,
      over: true,
    })
    for (const resource of data.resources.filter((row) => row.kind === 'person')) {
      for (const day of capacity(resource.id, '2026-12-24', '2027-01-01')) {
        assert.containsSubset(day, { available: 0, allocated: 0, over: false })
      }
    }
  })

  test('computes Easter, observed Independence Day and Thanksgiving for any year', ({ assert }) => {
    assert.deepEqual(
      [2000, 2019, 2024, 2025, 2026, 2038, 2285].map((year) => findEasterSunday(year)),
      [
        '2000-04-23',
        '2019-04-21',
        '2024-03-31',
        '2025-04-20',
        '2026-04-05',
        '2038-04-25',
        '2285-03-22',
      ]
    )
    assert.deepEqual(
      [2025, 2026, 2027].map((year) => findIndependenceDay(year)),
      ['2025-07-04', '2026-07-03', '2027-07-05']
    )
    assert.deepEqual(
      [2024, 2025, 2026, 2030].map((year) => findThanksgiving(year)),
      ['2024-11-28', '2025-11-27', '2026-11-26', '2030-11-28']
    )
  })

  test('rejects a reference week whose scenarios exceed the four-digit date domain', ({
    assert,
  }) => {
    assert.throws(() => seedForCurrentWeek('9999-12-31'), RangeError)
  })
})
