import { describe, expect, it } from 'vitest'
import { MAX_HOURS_PER_DAY } from '@capacitylens/shared/types/entities'
import { makeActivity, makeResource } from '@/test/fixtures'
import { buildRepeatExpansion } from './buildRepeatExpansion'

type ExpansionInput = Parameters<typeof buildRepeatExpansion>[0]
type FlatExpansionInput = ExpansionInput['target'] &
  ExpansionInput['schedule'] &
  ExpansionInput['context']

// A Monday-to-Tuesday hourly allocation repeated weekly for four occurrences. Every guard test
// changes exactly one field from this valid baseline, so a null result points at that guard.
function validInput(overrides: Partial<FlatExpansionInput> = {}): ExpansionInput {
  const input: FlatExpansionInput = {
    activityId: 't1',
    create: { resourceId: 'r1', startDate: '2027-01-04', endDate: '2027-01-05' },
    attributedProjectId: undefined,
    daysOfWork: 2,
    daysOver: 2,
    effEndDate: '2027-01-05',
    effHoursPerDay: 4,
    ignoreWorkingDays: false,
    isBlocks: false,
    dateStyle: 'day-month',
    isDays: false,
    isExternal: false,
    mode: 'hourly',
    repeat: 'weekly',
    repeatUntil: '2027-01-25',
    repeatUntilMaximum: '2027-12-31',
    repeatToday: '2027-01-11',
    resourceId: 'r1',
    selectedActivity: makeActivity(),
    selectedEffectiveProjectId: 'p1',
    selectedResource: makeResource(),
    selectedEffectiveWeek: { kind: 'days', days: [1, 2, 3, 4, 5] },
    spanFitsDateDomain: true,
    startDate: '2027-01-04',
    validDaysOver: true,
    endDate: '2027-01-05',
    hoursPerDay: 4,
    usesTypedDateRange: true,
    typedDateSpanTooLong: false,
    spanLimitedByDateDomain: false,
    maximumDaysOver: 30,
    ...overrides,
  }
  // The flat baseline carries every target, schedule and context field the projection reads.
  return { target: input, schedule: input, context: input }
}

function expectRejected(overrides: Partial<FlatExpansionInput>) {
  expect(buildRepeatExpansion(validInput(overrides))).toBeNull()
}

function expectAccepted(overrides: Partial<FlatExpansionInput>) {
  expect(buildRepeatExpansion(validInput(overrides))).not.toBeNull()
}

describe('buildRepeatExpansion', () => {
  it('projects the repeated start dates for a valid creation without materialising drafts', () => {
    const expansion = buildRepeatExpansion(validInput())
    expect(expansion).toEqual({
      startDates: ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25'],
    })
  })

  it('uses calendar spans for external resources even in days and blocks modes', () => {
    const external = makeResource({ kind: 'external', workingDays: [] })
    for (const mode of ['hourly', 'days', 'blocks'] as const) {
      const expansion = buildRepeatExpansion(
        validInput({
          isExternal: true,
          mode,
          isDays: mode === 'days',
          isBlocks: mode === 'blocks',
          selectedResource: external,
          selectedEffectiveWeek: { kind: 'days', days: [] },
          effHoursPerDay: 0,
          daysOver: 0,
        })
      )
      expect(expansion?.startDates).toEqual([
        '2027-01-04',
        '2027-01-11',
        '2027-01-18',
        '2027-01-25',
      ])
    }
  })

  it('returns null outside a repeating creation context', () => {
    expectRejected({ create: undefined })
    expectRejected({ repeat: 'none' })
    expectRejected({ selectedResource: undefined })
    expectRejected({ selectedEffectiveWeek: undefined })
    expectRejected({ resourceId: '' })
    expectRejected({ activityId: '' })
    expectRejected({ selectedActivity: undefined })
  })

  it('returns null when the allocation span is not a valid date range', () => {
    expectRejected({ startDate: 'not-a-date' })
    expectRejected({ effEndDate: 'not-a-date' })
    expectRejected({ effEndDate: '2027-01-03' })
    expectAccepted({ effEndDate: '2027-01-04' })
  })

  it('keeps repeat until inside the minimum and maximum bounds', () => {
    expectRejected({ repeatUntil: 'not-a-date' })
    expectRejected({ repeatUntil: '2027-01-10' })
    expectAccepted({ repeatUntil: '2027-01-11' })
    expectRejected({ repeatUntilMaximum: undefined })
    expectRejected({ repeatUntil: '2027-02-02', repeatUntilMaximum: '2027-02-01' })
    expectAccepted({ repeatUntil: '2027-02-01', repeatUntilMaximum: '2027-02-01' })
  })

  it('requires a valid days-over span in days and blocks modes', () => {
    expectRejected({ isDays: true, mode: 'days', validDaysOver: false })
    expectRejected({ isDays: true, mode: 'days', spanFitsDateDomain: false })
    expectRejected({ isBlocks: true, mode: 'blocks', validDaysOver: false })
    expectAccepted({ isBlocks: true, mode: 'blocks', effHoursPerDay: 0 })
    expectAccepted({ isDays: true, mode: 'days' })
  })

  it('requires positive days of work in days mode', () => {
    expectRejected({ isDays: true, mode: 'days', daysOfWork: 0 })
    expectRejected({ isDays: true, mode: 'days', daysOfWork: Number.NaN })
    expectAccepted({ isBlocks: true, mode: 'blocks', daysOfWork: 0 })
  })

  it('requires hours per day between zero exclusive and the daily maximum in hourly mode', () => {
    expectRejected({ effHoursPerDay: 0 })
    expectRejected({ effHoursPerDay: Number.NaN })
    expectRejected({ effHoursPerDay: Number.POSITIVE_INFINITY })
    expectRejected({ effHoursPerDay: MAX_HOURS_PER_DAY + 1 })
    expectAccepted({ effHoursPerDay: MAX_HOURS_PER_DAY })
    // The preview applies the same draft rules as Save, including the typed hours.
    expectRejected({ hoursPerDay: 0 })
    expectAccepted({
      isExternal: true,
      selectedResource: makeResource({ kind: 'external' }),
      effHoursPerDay: 0,
    })
  })

  it('returns null when a placeholder cannot take the selected project', () => {
    const unbound = makeResource({ kind: 'placeholder', projectId: null })
    expectRejected({ selectedResource: unbound, selectedEffectiveProjectId: 'p1' })
    const bound = makeResource({ kind: 'placeholder', projectId: 'p1' })
    expectAccepted({ selectedResource: bound, selectedEffectiveProjectId: 'p1' })
  })

  it('returns null instead of throwing when the expansion cannot fit the date domain', () => {
    expectRejected({
      repeatUntil: '2027-12-31',
      repeatUntilMaximum: '2028-12-31',
      startDate: '2027-01-04',
    })
    // A near-boundary hourly repeat whose last occurrence end overflows 9999-12-31 returns null.
    expectRejected({
      create: { resourceId: 'r1', startDate: '9999-11-30', endDate: '9999-12-02' },
      startDate: '9999-11-30',
      endDate: '9999-12-02',
      effEndDate: '9999-12-02',
      repeat: 'monthly',
      repeatUntil: '9999-12-31',
      repeatUntilMaximum: '9999-12-31',
      repeatToday: '9999-11-30',
    })
    // A near-boundary days-mode repeat whose last working span overflows 9999-12-31 returns null.
    expectRejected({
      mode: 'days',
      isDays: true,
      usesTypedDateRange: false,
      create: { resourceId: 'r1', startDate: '9999-09-30', endDate: '9999-10-02' },
      startDate: '9999-09-30',
      endDate: '9999-10-02',
      effEndDate: '9999-10-02',
      daysOver: 3,
      daysOfWork: 3,
      ignoreWorkingDays: true,
      repeat: 'monthly',
      repeatUntil: '9999-12-31',
      repeatUntilMaximum: '9999-12-31',
      repeatToday: '9999-09-30',
    })
  })
})
