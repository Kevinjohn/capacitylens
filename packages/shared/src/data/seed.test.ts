import { describe, expect, it } from 'vitest'
import { demoSeed, seed, seedForCurrentWeek } from './seed.js'
import { calculateDayIndex } from '../lib/dateMath.js'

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
})

describe('runtime demo seed', () => {
  it('shifts date scenarios onto the reference week while retaining their relative layout', () => {
    const fixed = demoSeed()
    // Wednesday; week starts Monday 15th.
    const current = seedForCurrentWeek('2031-09-17')

    expect(current.allocations[0]).toMatchObject({
      startDate: '2031-09-15',
      endDate: '2031-09-18',
    })
    expect(current.allocations.map((row) => row.id)).toEqual(fixed.allocations.map((row) => row.id))
    const currentStart = current.allocations[0]?.startDate
    const fixedStart = fixed.allocations[0]?.startDate
    expect(currentStart).toBeDefined()
    expect(fixedStart).toBeDefined()
    if (currentStart === undefined || fixedStart === undefined) {
      throw new Error('Seed must include an allocation.')
    }
    expect(
      current.allocations.map((row) => calculateDayIndex(row.startDate, currentStart))
    ).toEqual(fixed.allocations.map((row) => calculateDayIndex(row.startDate, fixedStart)))
    expect(current.allocations.map((row) => calculateDayIndex(row.endDate, row.startDate))).toEqual(
      fixed.allocations.map((row) => calculateDayIndex(row.endDate, row.startDate))
    )
    expect(current.timeOff[0]).toMatchObject({
      startDate: '2031-09-24',
      endDate: '2031-09-26',
    })
    expect(current.companies).toEqual(fixed.companies)
  })
  it('rejects a reference week whose scenarios exceed the four-digit date domain', () => {
    expect(() => seedForCurrentWeek('9999-12-31')).toThrow(RangeError)
  })
})

describe('demo studio team', () => {
  it('has 34 people in six disciplines while the fixture seed stays small', () => {
    const demo = demoSeed()
    const studioPeople = demo.resources.filter(
      (row) => row.companyId === 'a-studio' && row.kind === 'person'
    )
    const disciplines = demo.disciplines.filter((row) => row.companyId === 'a-studio')
    const headcount = disciplines.map((discipline) => [
      discipline.name,
      studioPeople.filter((person) => person.disciplineId === discipline.id).length,
    ])

    expect(headcount).toEqual([
      ['Project Management', 4],
      ['Client Services', 2],
      ['Creatives', 8],
      ['Front-End Dev', 9],
      ['Back-end Engineer', 9],
      ['Marketing', 2],
    ])
    expect(
      demo.resources.filter((row) => row.companyId === 'a-studio').length
    ).toBeGreaterThanOrEqual(35)
    const fixtureIds = new Set(seed().resources.map((row) => row.id))
    for (const person of studioPeople.filter((row) => !fixtureIds.has(row.id))) {
      const discipline = disciplines.find((row) => row.id === person.disciplineId)
      expect(person.color).toBe(discipline?.color)
      expect(demo.allocations.some((row) => row.resourceId === person.id)).toBe(true)
    }
    expect(new Set(demo.resources.map((row) => row.id)).size).toBe(demo.resources.length)
    expect(new Set(demo.allocations.map((row) => row.id)).size).toBe(demo.allocations.length)
    expect(seed().resources.filter((row) => row.companyId === 'a-studio')).toHaveLength(6)
  })
})
