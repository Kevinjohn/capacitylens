import { describe, expect, it } from 'vitest'
import { resolveEffectiveWorkingWeek } from '@capacitylens/shared/lib/workingWeek'
import type { Resource, Weekday } from '@capacitylens/shared/types/entities'
import { makeClosure, makeResource, makeTimeOff, WORKDAYS } from '@/test/fixtures'
import { resolvePlacementBlockReason } from './creationAvailability'

// 1 June 2026 is a Monday. Each case changes only the options it is about.
const person = makeResource({ name: 'Bruce Wayne' })
const external = makeResource({ kind: 'external', workingDays: [] })
const holiday = makeTimeOff({ startDate: '2026-06-03', endDate: '2026-06-04' })
const closure = makeClosure({ startDate: '2026-06-03', endDate: '2026-06-04' })

type Input = Parameters<typeof resolvePlacementBlockReason>[0]

function resolveReason({
  companyWorkingDays = WORKDAYS,
  resource = person,
  ...options
}: Partial<Omit<Input, 'effectiveWeek'>> & { companyWorkingDays?: Weekday[] }) {
  return resolvePlacementBlockReason({
    resource,
    date: '2026-06-03',
    effectiveWeek: resolveEffectiveWorkingWeek(resource, companyWorkingDays),
    ignoreWorkingDays: false,
    timeOff: [],
    closures: [],
    ...options,
  })
}

describe('working days', () => {
  const tuesdayThursday: Resource = { ...person, workingDays: [2, 4] }

  it('blocks a day off in either the company or the personal week', () => {
    expect(resolveReason({ date: '2026-06-01', companyWorkingDays: [2, 3, 4, 5] })).toBe(
      'non-working'
    )
    expect(resolveReason({ date: '2026-06-06', companyWorkingDays: [0, 1, 2, 3, 4, 5, 6] })).toBe(
      'non-working'
    )
    expect(resolveReason({ resource: tuesdayThursday, date: '2026-06-01' })).toBe('non-working')
    expect(
      resolveReason({
        resource: tuesdayThursday,
        date: '2026-06-04',
        companyWorkingDays: [1, 2, 3],
      })
    ).toBe('non-working')
    expect(resolveReason({ resource: tuesdayThursday, date: '2026-06-02' })).toBeNull()
  })

  it('blocks every day when the company and personal weeks share none', () => {
    const reasons = ['2026-06-01', '2026-06-02', '2026-06-06'].map((date) =>
      resolveReason({ resource: { ...person, workingDays: [] }, date })
    )
    expect(reasons).toEqual(['non-working', 'non-working', 'non-working'])
  })

  it('allows a non-working day only when the booking ignores working days', () => {
    const friday = { date: '2026-06-05', companyWorkingDays: [1, 2, 3, 4] as Weekday[] }
    expect(resolveReason(friday)).toBe('non-working')
    expect(resolveReason({ ...friday, ignoreWorkingDays: true })).toBeNull()
  })

  it('holds an external to the company week without a personal one', () => {
    expect(
      resolveReason({
        resource: external,
        date: '2026-06-01',
        companyWorkingDays: [2, 3, 4, 5],
      })
    ).toBe('non-working')
    expect(resolveReason({ resource: external, date: '2026-06-01' })).toBeNull()
  })
})

describe('time off and closures', () => {
  it("blocks the resource's own time off and no one else's", () => {
    expect(resolveReason({ timeOff: [holiday] })).toBe('time-off')
    expect(resolveReason({ date: '2026-06-02', timeOff: [holiday] })).toBeNull()
    expect(resolveReason({ timeOff: [{ ...holiday, resourceId: 'r2' }] })).toBeNull()
  })

  it('blocks a company closure', () => {
    expect(resolveReason({ closures: [closure] })).toBe('time-off')
    expect(resolveReason({ date: '2026-06-02', closures: [closure] })).toBeNull()
  })

  it('never lets ignoring working days bypass time off or a closure', () => {
    const wednesdayOff = { companyWorkingDays: [1, 2] as Weekday[], ignoreWorkingDays: true }
    expect(resolveReason({ ...wednesdayOff, timeOff: [holiday] })).toBe('time-off')
    expect(resolveReason({ ...wednesdayOff, closures: [closure] })).toBe('time-off')
  })

  it('leaves externals open during time off and closures', () => {
    const absences = { resource: external, timeOff: [holiday], closures: [closure] }
    expect(resolveReason(absences)).toBeNull()
    expect(resolveReason({ ...absences, ignoreWorkingDays: true })).toBeNull()
  })

  it('checks each kind of absence only when the surface supplies it', () => {
    expect(resolveReason({ timeOff: 'ignored', closures: 'ignored' })).toBeNull()
    expect(resolveReason({ timeOff: [holiday], closures: 'ignored' })).toBe('time-off')
    expect(resolveReason({ timeOff: 'ignored', closures: [closure] })).toBe('time-off')
    expect(resolveReason({ date: '2026-06-06', timeOff: 'ignored', closures: 'ignored' })).toBe(
      'non-working'
    )
  })
})
