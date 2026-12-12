import { describe, expect, it } from 'vitest'
import { demoSeed, seed, seedForCurrentWeek } from './seed.js'
import { findEasterSunday, findIndependenceDay, findThanksgiving } from './seed/annualClosures.js'
import { addDaysISO, calculateDayIndex, getWeekday } from '../lib/dateMath.js'
import { buildCompanyExport, parseCompanyExport, serializeCompanyExport } from './companyExport.js'
import { buildCapacityWindow, resolveUtilisationFromCapacity } from '../lib/capacity.js'
import { isStartOnNonEffectiveWeekday, resolveEffectiveWorkingWeek } from '../lib/workingWeek.js'
import { isPresetColor, NEUTRAL_COLOR } from '../lib/color.js'
import { ALLOCATION_STATUSES, EMPLOYMENT_TYPES, TIME_OFF_TYPES } from '../types/entities.js'
import type { AppData } from '../types/entities.js'

const STUDIO = 'a-studio'
const SEED_WEEK = '2026-06-01'

/** The demo studio's rows of every table. */
function studio(data: AppData): AppData {
  const own = <T extends { companyId?: string; id: string }>(rows: T[]) =>
    rows.filter((row) => (row.companyId ?? row.id) === STUDIO)
  return {
    companies: own(data.companies),
    disciplines: own(data.disciplines),
    resources: own(data.resources),
    clients: own(data.clients),
    projects: own(data.projects),
    phases: own(data.phases),
    activities: own(data.activities),
    allocations: own(data.allocations),
    timeOff: own(data.timeOff),
    closures: own(data.closures),
  }
}

/** The one row matching a predicate; fails the test when there is none. */
function only<T>(rows: T[], predicate: (row: T) => boolean): T {
  const row = rows.find(predicate)
  if (row === undefined) throw new Error('Expected a matching demo row.')
  return row
}

describe('fixed demo seed', () => {
  it('returns fresh tables, rows and nested working-day arrays on every call', () => {
    const first = seed()
    const second = seed()
    const expected = structuredClone(second)

    expect(first).toEqual(second)
    for (const company of first.companies) company.workingDays?.push(0)
    for (const resource of first.resources) {
      resource.workingDays.push(0)
      resource.halfDays.push(1)
    }
    for (const key of Object.keys(first) as (keyof typeof first)[]) {
      expect(first[key]).not.toBe(second[key])
      for (const row of first[key]) row.updatedAt = '2031-09-17T00:00:00.000Z'
      first[key].length = 0
    }

    expect(second).toEqual(expected)
    expect(seed()).toEqual(expected)
  })

  it('keeps the small test fixture the server and browser specs rely on', () => {
    const fixture = studio(seed())
    expect(fixture.resources.map((row) => row.id)).toEqual([
      'r-tyler',
      'r-pam',
      'r-nike',
      'r-alex',
      'r-ph-designer',
      'r-ext-northstar',
    ])
    expect(fixture.disciplines.map((row) => row.name)).toEqual([
      'Design',
      'Development',
      'Copywriting',
    ])
    expect(fixture.allocations.map((row) => row.id)).toEqual([
      'a-tyler-1',
      'a-tyler-2',
      'a-nike-1',
      'a-alex-1',
      'a-ph-1',
      'a-ext-1',
      'a-pam-1',
      'a-alex-design',
    ])
    expect(fixture.timeOff.map((row) => row.id)).toEqual(['to-tyler'])
    expect(fixture.closures).toEqual([])
    expect(fixture.companies[0]).toMatchObject({ placeholdersEnabled: null, externalEnabled: null })
  })
})

describe('demo studio', () => {
  const demo = studio(demoSeed())
  const active = demo.resources.filter((row) => row.archivedAt === null)
  const people = active.filter((row) => row.kind === 'person')
  const byId = new Map(demo.resources.map((row) => [row.id, row]))

  it('returns fresh copies on every call', () => {
    const first = demoSeed()
    const expected = structuredClone(demoSeed())
    for (const resource of first.resources) resource.workingDays.push(0)
    for (const key of Object.keys(first) as (keyof AppData)[]) first[key].length = 0
    expect(demoSeed()).toEqual(expected)
    const current = seedForCurrentWeek('2031-09-17')
    for (const key of Object.keys(current) as (keyof AppData)[]) current[key].length = 0
    expect(seedForCurrentWeek('2031-09-17').resources.length).toBeGreaterThan(40)
  })

  it('has 37 active people in seven disciplines, coloured by discipline', () => {
    const headcount = demo.disciplines.map((discipline) => [
      discipline.name,
      people.filter((person) => person.disciplineId === discipline.id).length,
    ])
    expect(headcount).toEqual([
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
        expect(resource.color).toBe(NEUTRAL_COLOR)
        continue
      }
      const discipline = only(demo.disciplines, (row) => row.id === resource.disciplineId)
      expect(resource.color).toBe(discipline.color)
    }
    for (const discipline of demo.disciplines) expect(isPresetColor(discipline.color)).toBe(true)
  })

  it('keeps the people demo:capture links to as active studio people', () => {
    for (const id of ['r-tyler', 'r-nike', 'r-pam', 'r-alex', 'r-john-stewart']) {
      expect(byId.get(id)).toMatchObject({ kind: 'person', archivedAt: null })
    }
  })

  it('mixes contracts, engagements, working patterns, availability and favourites', () => {
    const count = (predicate: (row: (typeof people)[number]) => boolean) =>
      people.filter(predicate).length
    for (const type of EMPLOYMENT_TYPES) {
      expect(count((row) => row.employmentType === type)).toBeGreaterThan(0)
    }
    expect(count((row) => row.engagement === 'supplementary')).toBeGreaterThanOrEqual(2)
    expect(count((row) => row.workingDays.join() === '1,2,3,4')).toBeGreaterThanOrEqual(2)
    expect(count((row) => row.halfDays.join() === '5')).toBeGreaterThanOrEqual(1)
    expect(count((row) => row.workingHoursPerDay === 6)).toBeGreaterThanOrEqual(1)
    expect(count((row) => row.isFavourite === true)).toBeGreaterThanOrEqual(3)
    expect(count((row) => row.isFavourite === true)).toBeLessThanOrEqual(4)
    // A starter next week or the one after, a freelancer who left last week and an engagement
    // ending four to six weeks out.
    const starts = people.flatMap((row) => row.firstAvailableDate ?? [])
    const ends = people.flatMap((row) => row.lastAvailableDate ?? [])
    expect(starts.some((date) => date >= '2026-06-08' && date <= '2026-06-19')).toBe(true)
    expect(ends).toContain('2026-05-29')
    expect(ends.some((date) => date >= '2026-06-29' && date <= '2026-07-17')).toBe(true)
  })

  it('has project-bound placeholders, two partner studios and archived former freelancers', () => {
    const placeholders = active.filter((row) => row.kind === 'placeholder')
    expect(placeholders.length).toBeGreaterThanOrEqual(2)
    expect(placeholders.length).toBeLessThanOrEqual(3)
    for (const row of placeholders) expect(row.projectId).not.toBeNull()
    const externals = active.filter((row) => row.kind === 'external')
    expect(externals.map((row) => row.name)).toEqual(
      expect.arrayContaining(['Justice Society', 'Doom Patrol'])
    )
    const archived = demo.resources.filter((row) => row.archivedAt !== null)
    expect(archived.length).toBeGreaterThanOrEqual(1)
    expect(archived.length).toBeLessThanOrEqual(2)
    for (const row of archived) expect(row.employmentType).not.toBe('permanent')
    expect(demo.companies[0]).toMatchObject({ placeholdersEnabled: true, externalEnabled: true })
  })

  it('has four active clients and seven active projects, one client owning three', () => {
    const clients = demo.clients.filter((row) => !row.builtin && row.archivedAt === null)
    const projects = demo.projects.filter((row) => row.archivedAt === null)
    expect(clients).toHaveLength(4)
    expect(projects).toHaveLength(7)
    expect(
      clients.map((client) => projects.filter((row) => row.clientId === client.id).length).sort()
    ).toEqual([1, 1, 2, 3])
    expect(demo.projects.filter((row) => row.archivedAt !== null)).toHaveLength(1)
    const coded = demo.projects.filter((row) => row.isPrivate === true)
    expect(coded).toHaveLength(1)
    expect(coded[0]?.codeName).toBeTruthy()
    expect(demo.clients.filter((row) => row.isPrivate === true || row.codeName !== null)).toEqual(
      []
    )
    const watchtower = demo.phases.filter((row) => row.projectId === 'p-acme')
    expect(watchtower.map((row) => row.name).sort()).toEqual(
      ['Build', 'Design', 'Discovery', 'Launch', 'QA'].sort()
    )
    expect(only(demo.projects, (row) => row.id === 'p-acme').clientId).toBe(
      only(clients, (row) => projects.filter((p) => p.clientId === row.id).length === 3).id
    )
  })

  it('gives every studio project its client colour, one colour per client', () => {
    const clients = demo.clients.filter((row) => !row.builtin)
    expect(new Set(clients.map((row) => row.color)).size).toBe(clients.length)
    for (const client of clients) expect(isPresetColor(client.color)).toBe(true)
    for (const project of demo.projects) {
      expect(project.color).toBe(only(clients, (row) => row.id === project.clientId).color)
    }
  })

  it('books work in stints of three weeks at most, across several clients per discipline', () => {
    for (const row of demo.allocations) {
      expect(calculateDayIndex(row.endDate, row.startDate), row.id).toBeLessThan(21)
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
      expect(new Set(clientIds).size, discipline.name).toBeGreaterThanOrEqual(3)
    }
  })

  it('splits every booked permanent person across more than one thread this week and next', () => {
    const permanent = people.filter((row) => row.employmentType === 'permanent')
    expect(permanent.length).toBeGreaterThan(20)
    for (const person of permanent) {
      const threads = demo.allocations
        .filter(
          (row) =>
            row.resourceId === person.id &&
            row.endDate >= '2026-06-01' &&
            row.startDate <= '2026-06-12'
        )
        .map((row) => `${row.activityId} ${row.projectId ?? ''}`)
      if (threads.length > 0) expect(new Set(threads).size, person.id).toBeGreaterThanOrEqual(2)
    }
  })

  it('gives each project in delivery one project manager', () => {
    const managers = new Map<string, Set<string>>()
    for (const row of demo.allocations) {
      if (row.activityId !== 't-delivery' || row.projectId === null) continue
      managers.set(row.projectId, (managers.get(row.projectId) ?? new Set()).add(row.resourceId))
    }
    // The retainer is account-managed and the pitch is pre-sales; neither has a project manager.
    expect([...managers.keys()].sort()).toEqual(
      ['p-acme', 'p-brand', 'p-planet-web', 'p-queen-app', 'p-star-labs'].sort()
    )
    for (const [projectId, owners] of managers) expect(owners.size, projectId).toBe(1)
  })

  it('books partner studios, every status and activity kind, a series, tasks and notes', () => {
    const activities = new Map(demo.activities.map((row) => [row.id, row]))
    for (const name of ['Justice Society', 'Doom Patrol']) {
      const partner = only(demo.resources, (row) => row.name === name)
      const bookings = demo.allocations.filter((row) => row.resourceId === partner.id)
      expect(bookings.length).toBeGreaterThan(0)
      for (const row of bookings) expect(row.hoursPerDay).toBe(0)
    }
    for (const status of ALLOCATION_STATUSES) {
      expect(demo.allocations.some((row) => row.status === status)).toBe(true)
    }
    for (const row of demo.allocations) {
      if (row.status === 'completed') expect(row.endDate < SEED_WEEK).toBe(true)
    }
    expect(
      demo.allocations.some(
        (row) =>
          row.status === 'tentative' &&
          row.startDate >= '2026-06-15' &&
          row.startDate < '2026-07-06'
      )
    ).toBe(true)
    const kinds = demo.allocations.map((row) => activities.get(row.activityId)?.kind)
    expect(new Set(kinds)).toEqual(new Set(['project', 'internal', 'allProjects']))
    const allProjects = demo.allocations.filter(
      (row) => activities.get(row.activityId)?.kind === 'allProjects'
    )
    expect(allProjects.some((row) => row.projectId !== null)).toBe(true)
    expect(allProjects.some((row) => row.projectId === null)).toBe(true)
    const series = demo.allocations.filter((row) => row.seriesId !== null)
    expect(new Set(series.map((row) => row.seriesId)).size).toBe(1)
    expect(series.length).toBeGreaterThanOrEqual(8)
    for (const [index, row] of series.entries()) {
      expect(row.startDate).toBe(addDaysISO('2026-05-25', 7 * index))
    }
    expect(demo.allocations.some((row) => row.task !== null)).toBe(true)
    expect(demo.allocations.some((row) => row.note !== null)).toBe(true)
    expect(demo.allocations.some((row) => row.startDate < SEED_WEEK)).toBe(true)
    expect(demo.allocations.some((row) => row.endDate >= '2026-07-13')).toBe(true)
  })

  it('shows over-allocated, half-booked and benched people next week', () => {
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
    expect(utilisation.filter((row) => row.over).length).toBeGreaterThanOrEqual(3)
    expect(
      utilisation.filter((row) => !row.over && row.ratio >= 0.5 && row.ratio <= 0.75).length
    ).toBeGreaterThanOrEqual(2)
    const bench = people.filter(
      (row, index) =>
        !utilisation[index]?.booked &&
        available.includes(row) &&
        (row.lastAvailableDate ?? '9999-12-31') >= '2026-06-12'
    )
    expect(bench.length).toBeGreaterThanOrEqual(2)
  })

  it('covers every time-off type for people', () => {
    expect(demo.timeOff.length).toBeGreaterThanOrEqual(6)
    expect(demo.timeOff.length).toBeLessThanOrEqual(8)
    expect(new Set(demo.timeOff.map((row) => row.type))).toEqual(new Set(TIME_OFF_TYPES))
    for (const row of demo.timeOff) expect(byId.get(row.resourceId)?.kind).toBe('person')
  })

  it('books people only inside their availability and from a working day', () => {
    for (const row of demo.allocations) {
      const resource = byId.get(row.resourceId)
      expect(resource?.archivedAt).toBeNull()
      if (resource?.kind !== 'person') continue
      if (resource.firstAvailableDate) {
        expect(row.startDate >= resource.firstAvailableDate).toBe(true)
      }
      if (resource.lastAvailableDate) expect(row.endDate <= resource.lastAvailableDate).toBe(true)
      const weekday = new Date(`${row.startDate}T00:00:00Z`).getUTCDay()
      expect(resource.workingDays).toContain(weekday)
    }
  })

  it('passes the company import validation with unique ids', () => {
    for (const data of [demoSeed(), seedForCurrentWeek('2026-12-10')]) {
      const document = buildCompanyExport(data, { companyId: STUDIO, completeness: 'full' })
      expect(() => parseCompanyExport(serializeCompanyExport(document))).not.toThrow()
      for (const key of Object.keys(data) as (keyof AppData)[]) {
        const ids = data[key].map((row) => row.id)
        expect(new Set(ids).size, key).toBe(ids.length)
      }
    }
  })
})

describe('runtime demo seed', () => {
  it('shifts dated scenarios onto the reference week while retaining their relative layout', () => {
    const fixed = demoSeed()
    // Wednesday; week starts Monday 15th.
    const current = seedForCurrentWeek('2031-09-17')
    const offset = calculateDayIndex('2031-09-15', SEED_WEEK)

    expect(current.allocations[0]).toMatchObject({
      startDate: '2031-09-15',
      endDate: '2031-09-18',
    })
    for (const key of ['allocations', 'timeOff'] as const) {
      expect(current[key].map((row) => row.id)).toEqual(fixed[key].map((row) => row.id))
      const original = new Map(fixed[key].map((row) => [row.id, row]))
      expect(
        current[key].map((row) => [
          calculateDayIndex(row.startDate, original.get(row.id)?.startDate ?? ''),
          calculateDayIndex(row.endDate, original.get(row.id)?.endDate ?? ''),
        ])
      ).toEqual(fixed[key].map(() => [offset, offset]))
    }
    expect(current.timeOff[0]).toMatchObject({
      startDate: '2031-09-24',
      endDate: '2031-09-26',
    })
    const shifted = (date: string | null) => (date === null ? null : addDaysISO(date, offset))
    expect(
      current.resources.map((row) => [row.id, row.firstAvailableDate, row.lastAvailableDate])
    ).toEqual(
      fixed.resources.map((row) => [
        row.id,
        shifted(row.firstAvailableDate),
        shifted(row.lastAvailableDate),
      ])
    )
    expect(current.resources.some((row) => row.lastAvailableDate !== null)).toBe(true)
    expect(current.companies).toEqual(fixed.companies)
  })

  it('anchors annual closures to their real calendar dates for the reference week', () => {
    const closures = (referenceDate: string) =>
      Object.fromEntries(
        seedForCurrentWeek(referenceDate).closures.map((row) => [
          row.name,
          [row.startDate, row.endDate],
        ])
      )
    expect(closures('2026-12-10')).toEqual({
      'Easter': ['2027-03-26', '2027-03-29'],
      'Independence Day': ['2027-07-05', '2027-07-05'],
      'Thanksgiving & Black Friday': ['2027-11-25', '2027-11-26'],
      'Christmas & New Year shutdown': ['2026-12-24', '2027-01-01'],
    })
    // Between Christmas and New Year the current shutdown still shows; earlier in the year every
    // closure is this year's.
    expect(closures('2027-01-01')['Christmas & New Year shutdown']).toEqual([
      '2026-12-24',
      '2027-01-01',
    ])
    // A week that starts on New Year's Day still shows the shutdown ending that day.
    expect(closures('2029-01-01')['Christmas & New Year shutdown']).toEqual([
      '2028-12-24',
      '2029-01-01',
    ])
    expect(closures('2028-02-02')).toEqual({
      'Easter': ['2028-04-14', '2028-04-17'],
      'Independence Day': ['2028-07-04', '2028-07-04'],
      'Thanksgiving & Black Friday': ['2028-11-23', '2028-11-24'],
      'Christmas & New Year shutdown': ['2028-12-24', '2029-01-01'],
    })
    // The fixed demo anchors them to the seed week.
    expect(demoSeed().closures.map((row) => row.startDate)).toEqual([
      '2027-03-26',
      '2026-07-03',
      '2026-11-26',
      '2026-12-24',
    ])
  })

  it.each([
    ['Christmas and New Year', '2026-12-13', 'cl-winter-shutdown'],
    ['Easter', '2027-03-23', 'cl-easter'],
    ['observed Independence Day', '2026-06-30', 'cl-independence-day'],
    ['Thanksgiving', '2026-11-25', 'cl-thanksgiving'],
  ])('leaves %s unbooked and keeps valid allocation starts', (_, reference, closureId) => {
    const data = studio(seedForCurrentWeek(reference))
    const company = only(data.companies, () => true)
    const holiday = only(data.closures, (row) => row.id === closureId)
    const resources = new Map(data.resources.map((row) => [row.id, row]))
    expect(data.allocations.some((row) => row.endDate < holiday.startDate)).toBe(true)
    expect(data.allocations.some((row) => row.startDate > holiday.endDate)).toBe(true)
    expect(data.allocations).toEqual(studio(seedForCurrentWeek(reference)).allocations)
    expect(new Set(data.allocations.map((row) => row.id)).size).toBe(data.allocations.length)
    for (const row of data.allocations) {
      expect(
        data.closures.some(
          (closure) => row.startDate <= closure.endDate && row.endDate >= closure.startDate
        ),
        row.id
      ).toBe(false)
      const resource = resources.get(row.resourceId)
      if (!resource) throw new Error(`Missing demo resource for ${row.id}`)
      const week = resolveEffectiveWorkingWeek(resource, company.workingDays ?? [])
      expect(
        isStartOnNonEffectiveWeekday(
          week,
          row.ignoreWorkingDays ?? false,
          getWeekday(row.startDate)
        ),
        row.id
      ).toBe(false)
      if (resource.firstAvailableDate) {
        expect(row.startDate >= resource.firstAvailableDate).toBe(true)
      }
      if (resource.lastAvailableDate) expect(row.endDate <= resource.lastAvailableDate).toBe(true)
    }
    const document = buildCompanyExport(data, { companyId: STUDIO, completeness: 'full' })
    expect(() => parseCompanyExport(serializeCompanyExport(document))).not.toThrow()
  })

  it('resumes bookings after the shutdown and keeps real overload and time-off conflicts', () => {
    const data = studio(seedForCurrentWeek('2026-12-13'))
    const company = only(data.companies, () => true)
    const booking = only(demoSeed().allocations, (row) => row.id === 'a-demo-kyle-rayner-1')
    expect(data.allocations.filter((row) => row.id.startsWith(booking.id))).toEqual([
      { ...booking, startDate: '2026-12-21', endDate: '2026-12-23' },
      {
        ...booking,
        id: 'a-demo-kyle-rayner-1-after-2027-01-04',
        startDate: '2027-01-04',
        endDate: '2027-01-06',
      },
    ])
    const standups = data.allocations.filter((row) => row.seriesId === 'series-queen-standup')
    expect(standups.map((row) => row.startDate)).toContain('2026-12-21')
    expect(standups.map((row) => row.startDate)).not.toContain('2026-12-28')
    expect(standups.map((row) => row.startDate)).toContain('2027-01-04')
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
      expect(
        capacity(id, '2026-12-14', '2026-12-18').some((day) => day.over),
        id
      ).toBe(true)
    }
    expect(data.timeOff).toContainEqual(
      expect.objectContaining({
        resourceId: 'r-jessica-cruz',
        type: 'sick',
        startDate: '2026-12-08',
        endDate: '2026-12-09',
      })
    )
    expect(capacity('r-jessica-cruz', '2026-12-08', '2026-12-08')[0]).toMatchObject({
      available: 0,
      allocated: 6,
      over: true,
    })
    for (const resource of data.resources.filter((row) => row.kind === 'person')) {
      for (const day of capacity(resource.id, '2026-12-24', '2027-01-01')) {
        expect(day, resource.id).toMatchObject({ available: 0, allocated: 0, over: false })
      }
    }
  })

  it('computes Easter, observed Independence Day and Thanksgiving for any year', () => {
    expect(
      [2000, 2019, 2024, 2025, 2026, 2038, 2285].map((year) => findEasterSunday(year))
    ).toEqual([
      '2000-04-23',
      '2019-04-21',
      '2024-03-31',
      '2025-04-20',
      '2026-04-05',
      '2038-04-25',
      '2285-03-22',
    ])
    // A Saturday July 4 is observed on Friday, a Sunday one on Monday.
    expect([2025, 2026, 2027].map((year) => findIndependenceDay(year))).toEqual([
      '2025-07-04',
      '2026-07-03',
      '2027-07-05',
    ])
    expect([2024, 2025, 2026, 2030].map((year) => findThanksgiving(year))).toEqual([
      '2024-11-28',
      '2025-11-27',
      '2026-11-26',
      '2030-11-28',
    ])
  })

  it('rejects a reference week whose scenarios exceed the four-digit date domain', () => {
    expect(() => seedForCurrentWeek('9999-12-31')).toThrow(RangeError)
  })
})
